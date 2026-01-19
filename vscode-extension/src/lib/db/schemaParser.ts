import * as vscode from 'vscode';
import * as path from 'path';

export interface TableSchema {
    name: string;
    columns: Map<string, string>; // colName -> type
    definitionType: 'CREATE' | 'ALTER'; // Track if this is a full definition or a modification
    fileUri?: vscode.Uri; // To track where it came from
    line?: number;
    policies?: string[]; // [v20.1] RLS Policies
    foreignKeys?: string[]; // [v20.1] Constraints
    rlsEnabled?: boolean;
}

export interface TypeSchema {
    name: string;
    properties: Map<string, string>; // key -> type
}

export class SchemaParser {
    // [v20.2] MISSION: Type Mapping Table (SQL -> Code)
    private static readonly TYPE_MAPPING: Record<string, { ts: string; rust: string }> = {
        'uuid': { ts: 'string', rust: 'Uuid' },
        'text': { ts: 'string', rust: 'String' },
        'varchar': { ts: 'string', rust: 'String' },
        'int': { ts: 'number', rust: 'i32' },
        'int4': { ts: 'number', rust: 'i32' },
        'int8': { ts: 'number', rust: 'i64' },
        'serial': { ts: 'number', rust: 'i32' },
        'bigserial': { ts: 'number', rust: 'i64' },
        'boolean': { ts: 'boolean', rust: 'bool' },
        'bool': { ts: 'boolean', rust: 'bool' },
        'timestamptz': { ts: 'string', rust: 'DateTime<Utc>' },
        'timestamp': { ts: 'string', rust: 'DateTime<Utc>' },
        'jsonb': { ts: 'any', rust: 'serde_json::Value' },
        'numeric': { ts: 'number', rust: 'f64' }
    };

    /**
     * Parses simple CREATE TABLE and ALTER TABLE SQL statements.
     */
    public parseSql(content: string): TableSchema[] {
        const schemas: TableSchema[] = [];
        const lines = content.split('\n');
        let currentTable: TableSchema | null = null;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('--')) continue;

            // Detect CREATE TABLE
            const createMatch = trimmed.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([a-zA-Z0-9_.]+)["`]?/i);
            if (createMatch) {
                if (currentTable) schemas.push(currentTable);
                currentTable = {
                    name: createMatch[1],
                    columns: new Map(),
                    definitionType: 'CREATE',
                    line: i,
                    policies: [],
                    foreignKeys: [],
                    rlsEnabled: false
                };
                continue;
            }

            if (currentTable) {
                if (trimmed.startsWith(');')) {
                    schemas.push(currentTable);
                    currentTable = null;
                    continue;
                }

                // Detect Inline Foreign Keys
                const fkMatch = trimmed.match(/FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([a-zA-Z0-9_.]+)/i);
                if (fkMatch) {
                    currentTable.foreignKeys?.push(`FK: ${fkMatch[1]} -> ${fkMatch[2]}`);
                }

                const colMatch = trimmed.match(/^["`]?([a-zA-Z0-9_]+)["`]?\s+([a-zA-Z0-9_()]+)/i);
                if (colMatch) {
                    const colName = colMatch[1];
                    let colType = colMatch[2].toLowerCase();
                    // [v20.2] Strip precision/length for mapping
                    colType = colType.split('(')[0];
                    currentTable.columns.set(colName, colType);
                }
            }

            // Detect RLS Policy
            const policyMatch = trimmed.match(/CREATE\s+POLICY\s+["']?([^"']+)["']?\s+ON\s+["`]?([a-zA-Z0-9_.]+)["`]?/i);
            if (policyMatch) {
                const tableName = policyMatch[2].toLowerCase();
                const policyName = policyMatch[1];
                const table = schemas.find(t => t.name.toLowerCase().endsWith(tableName));
                if (table) {
                    if (!table.policies) table.policies = [];
                    table.policies.push(policyName);
                }
            }

            // Detect ENABLE RLS
            const rlsMatch = trimmed.match(/ALTER\s+TABLE\s+["`]?([a-zA-Z0-9_.]+)["`]?\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/i);
            if (rlsMatch) {
                const tableName = rlsMatch[1].toLowerCase();
                const table = schemas.find(t => t.name.toLowerCase().endsWith(tableName));
                if (table) table.rlsEnabled = true;
            }

            // Detect ALTER TABLE ADD
            const alterAddMatch = trimmed.match(/ALTER\s+TABLE\s+["`]?([a-zA-Z0-9_.]+)["`]?\s+ADD\s+(?:COLUMN\s+)?["`]?([a-zA-Z0-9_]+)["`]?\s+([a-zA-Z0-9_()]+)/i);
            if (alterAddMatch) {
                const tableName = alterAddMatch[1];
                let table = schemas.find(t => t.name === tableName);
                if (!table) {
                    table = { name: tableName, columns: new Map(), definitionType: 'ALTER', policies: [], foreignKeys: [] };
                    schemas.push(table);
                }
                let colType = alterAddMatch[3].toLowerCase().split('(')[0];
                table.columns.set(alterAddMatch[2], colType);
            }
        }

        if (currentTable) schemas.push(currentTable);
        return schemas;
    }

    /**
     * [v20.2] Maps SQL Type to Target Language Type
     */
    public static mapType(sqlType: string, language: 'ts' | 'rust'): string {
        const mapping = this.TYPE_MAPPING[sqlType.toLowerCase()];
        if (!mapping) return language === 'ts' ? 'any' : 'String';
        return language === 'ts' ? mapping.ts : mapping.rust;
    }

    /**
     * Parses TypeScript interfaces and type definitions
     */
    public parseTypes(content: string): TypeSchema[] {
        const schemas: TypeSchema[] = [];
        const interfaceRegex = /interface\s+([a-zA-Z0-9_]+)\s*{([^}]*)}/g;
        const typeRegex = /type\s+([a-zA-Z0-9_]+)\s*=\s*{([^}]*)}/g;

        let match;
        while ((match = interfaceRegex.exec(content)) !== null) {
            const name = match[1];
            const body = match[2];
            const properties = this._parseProps(body);
            schemas.push({ name, properties });
        }
        while ((match = typeRegex.exec(content)) !== null) {
            const name = match[1];
            const body = match[2];
            const properties = this._parseProps(body);
            schemas.push({ name, properties });
        }
        return schemas;
    }

    private _parseProps(body: string): Map<string, string> {
        const props = new Map<string, string>();
        const lines = body.split(/[\n;]/);
        for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const propMatch = trimmed.match(/^([a-zA-Z0-9_?]+)\s*:\s*(.+)$/);
            if (propMatch) {
                const key = propMatch[1].replace('?', '');
                props.set(key, propMatch[2]);
            }
        }
        return props;
    }

    public inferJson(jsonObject: any, rootName: string = 'root'): TypeSchema {
        const properties = new Map<string, string>();
        if (typeof jsonObject === 'object' && jsonObject !== null) {
            if (Array.isArray(jsonObject)) {
                if (jsonObject.length > 0) return this.inferJson(jsonObject[0], rootName);
                return { name: rootName, properties };
            }
            for (const key in jsonObject) {
                const val = jsonObject[key];
                properties.set(key, typeof val);
            }
        }
        return { name: rootName, properties };
    }
}
