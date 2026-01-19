import * as vscode from 'vscode';
import * as path from 'path';
import { SchemaParser, TableSchema, TypeSchema } from '../lib/db/schemaParser';
import { SidebarProvider } from '../SidebarProvider';
import { getSupabase } from './supabase';
import { AuthManager } from './auth';

export class DbIntegrityService {
    private _parser: SchemaParser;
    private _sqlWatcher: vscode.FileSystemWatcher | undefined;
    private _tsWatcher: vscode.FileSystemWatcher | undefined;
    private _diagnosticCollection: vscode.DiagnosticCollection;
    private _authManager: AuthManager;

    // Virtual Schema Map
    private _tables: Map<string, TableSchema> = new Map();
    private _types: Map<string, TypeSchema> = new Map();
    private _schemaErrors: vscode.Diagnostic[] = [];

    constructor(
        private _context: vscode.ExtensionContext,
        private _sidebarProvider: SidebarProvider
    ) {
        // [v17.2] Auth for Cloud Sync
        this._authManager = new AuthManager(_context);
        this._parser = new SchemaParser();
        this._diagnosticCollection = vscode.languages.createDiagnosticCollection('db-integrity');
        this._context.subscriptions.push(this._diagnosticCollection);
    }

    public async initialize() {
        // Initial Full Scan
        // [v10.27] Manual Trigger Only - Performance & Tier separation
        // await this.scanWorkspace(); 

        // Setup Watchers
        // this._createWatchers();

        // Listen for active editor changes to validate on the fly
        // vscode.window.onDidChangeActiveTextEditor(editor => {
        //     if (editor) {
        //         this.validateFile(editor.document);
        //     }
        // }, null, this._context.subscriptions);

        // vscode.workspace.onDidSaveTextDocument(doc => {
        //     this.validateFile(doc);
        //     // If it's a schema file, re-scan
        //     if (this._isSchemaFile(doc.fileName)) {
        //         this.scanWorkspace(); // For simplicity, full rescan. Incremental is better for large projects.
        //     }
        // }, null, this._context.subscriptions);
    }

    private _isSchemaFile(fsPath: string): boolean {
        return fsPath.includes('migrations') || fsPath.endsWith('.sql') || fsPath.includes('types') || fsPath.includes('models');
    }

    private _createWatchers() {
        this._sqlWatcher = vscode.workspace.createFileSystemWatcher('**/*.sql');
        this._tsWatcher = vscode.workspace.createFileSystemWatcher('**/*.{ts,json}');

        const refresh = () => this.scanWorkspace();

        this._sqlWatcher.onDidChange(refresh);
        this._sqlWatcher.onDidCreate(refresh);
        this._sqlWatcher.onDidDelete(refresh);

        this._tsWatcher.onDidChange(refresh);
        this._tsWatcher.onDidCreate(refresh);
        this._tsWatcher.onDidDelete(refresh);

        this._context.subscriptions.push(this._sqlWatcher);
        this._context.subscriptions.push(this._tsWatcher);
    }

    public async scanWorkspace() {
        console.log('[DbIntegrity] Scanning workspace for schema definitions...');
        this._diagnosticCollection.clear(); // Clear all previous errors
        this._tables.clear();
        this._types.clear();
        this._schemaErrors = []; // Reset schema errors

        // [v17.2] Exclude build artifacts to prevent duplicate definitions
        const files = await vscode.workspace.findFiles('**/*.{sql,ts,json}', '**/{node_modules,dist,out,build,.next,coverage}/**');

        for (const uri of files) {
            try {
                const doc = await vscode.workspace.openTextDocument(uri);
                const text = doc.getText();

                if (uri.fsPath.endsWith('.sql')) {
                    const tables = this._parser.parseSql(text);
                    tables.forEach(t => {
                        t.fileUri = uri; // Track source file
                        this._updateTableMap(t, doc);
                    });
                } else if (uri.fsPath.endsWith('.ts') && (uri.fsPath.includes('types') || uri.fsPath.includes('models'))) {
                    const types = this._parser.parseTypes(text);
                    types.forEach(t => this._types.set(t.name, t));
                } else if (uri.fsPath.endsWith('.json') && (uri.fsPath.includes('dummy') || uri.fsPath.includes('seed'))) {
                    // Infer schema from JSON
                    try {
                        const json = JSON.parse(text);
                        const rootName = path.basename(uri.fsPath, '.json');
                        const schema = this._parser.inferJson(json, rootName);
                        this._types.set(schema.name, schema);
                    } catch (e) {
                        console.warn('Failed to parse JSON:', uri.fsPath);
                    }
                }
            } catch (e) {
                console.error('Error parsing schema file:', uri.fsPath, e);
            }
        }

        console.log(`[DbIntegrity] Scan complete. Found ${this._tables.size} tables and ${this._types.size} types.`);
        this._updateSidebar();

        // Re-validate all visible editors to ensure immediate feedback
        vscode.window.visibleTextEditors.forEach(editor => {
            this.validateFile(editor.document);
        });
    }

    private _updateTableMap(newTable: TableSchema, doc: vscode.TextDocument) {
        // [v17.2] Normalize table name: strip 'public.' prefix AND lowercase to match Postgres behavior
        let tableName = newTable.name.toLowerCase();
        if (tableName.startsWith('public.')) {
            tableName = tableName.replace(/^public\./, '');
        }

        if (this._tables.has(tableName)) {
            const existing = this._tables.get(tableName)!;

            // Conflict Check: Duplicate CREATE TABLE
            if (newTable.definitionType === 'CREATE' && existing.definitionType === 'CREATE') {
                const line = newTable.line ?? 0;
                const lineText = doc.lineAt(line);
                const range = new vscode.Range(line, lineText.firstNonWhitespaceCharacterIndex, line, lineText.text.length);
                const diag = new vscode.Diagnostic(range, `[Critical Conflict] Shadow Conflict: Table '${tableName}' is defined multiple times across different SQL files.`, vscode.DiagnosticSeverity.Error);
                diag.source = 'Git Going Architect';
                // Add to current doc
                // 1. Fetch Remote Schema from Supabase (using lazy client)
                // TODO: Implement actual remote schema fetch via RPC or PostgREST on system tables if permissions allow.
                // For now, we rely on local parsing for speed and then verifying against Edge Function if needed.
                const existingDiags = this._diagnosticCollection.get(doc.uri) || [];
                // @ts-ignore
                this._diagnosticCollection.set(doc.uri, [...existingDiags, diag]);
                return;
            }

            // Merge columns
            newTable.columns.forEach((type, name) => {
                if (type === 'DROPPED') {
                    existing.columns.delete(name);
                } else {
                    existing.columns.set(name, type);
                }
            });
        } else {
            // New table
            if (newTable.definitionType === 'ALTER') {
                // Warning: Altering unknown table
                // But maybe it's just allowed if order of parsing is weird. 
                // For now, allow but maybe warn?
            }
            this._tables.set(tableName, newTable);
        }
    }

    /**
     * [v20.3] MISSION: Direct SQL File Validation
     * Validates .sql files for conflicts without relying on AI.
     */
    public validateSqlFile(document: vscode.TextDocument) {
        if (!document.fileName.endsWith('.sql')) return;

        const text = document.getText();
        const diagnostics: vscode.Diagnostic[] = [];
        const lines = text.split('\n');

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();

            // Detect CREATE TABLE and check for shadow conflicts
            const createMatch = trimmed.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(?:public\.)?([a-zA-Z0-9_]+)["`]?/i);
            if (createMatch) {
                const tableName = createMatch[1].toLowerCase();
                if (this._tables.has(tableName)) {
                    const existingTable = this._tables.get(tableName)!;
                    // Only flag if defined in a DIFFERENT file
                    if (existingTable.fileUri && existingTable.fileUri.fsPath !== document.uri.fsPath) {
                        const range = new vscode.Range(i, 0, i, line.length);
                        const diag = new vscode.Diagnostic(
                            range,
                            `[Critical Conflict] Shadow Conflict: Table '${tableName}' already defined in ${existingTable.fileUri.fsPath.split('/').pop()}`,
                            vscode.DiagnosticSeverity.Error
                        );
                        diag.source = 'Git Going Architect';
                        diagnostics.push(diag);
                    }
                }
            }

            // Detect references to non-existent tables (e.g., REFERENCES, FROM, INSERT INTO)
            const refMatch = trimmed.match(/(?:REFERENCES|FROM|INTO|JOIN)\s+["`]?(?:public\.)?([a-zA-Z0-9_]+)["`]?/i);
            if (refMatch && this._tables.size > 0) {
                const refTableName = refMatch[1].toLowerCase();
                // Exclude common SQL keywords that might false-match
                if (!['select', 'where', 'and', 'or', 'using', 'on'].includes(refTableName)) {
                    if (!this._tables.has(refTableName) && !this._tables.has(`public.${refTableName}`)) {
                        // Check if it's defined later in the same file to avoid false positives
                        const laterDef = text.toLowerCase().includes(`create table ${refTableName}`) ||
                            text.toLowerCase().includes(`create table public.${refTableName}`);
                        if (!laterDef) {
                            const range = new vscode.Range(i, 0, i, line.length);
                            const diag = new vscode.Diagnostic(
                                range,
                                `[Potential Conflict] Table '${refTableName}' referenced but not found in schema.`,
                                vscode.DiagnosticSeverity.Warning
                            );
                            diag.source = 'Git Going Architect';
                            diagnostics.push(diag);
                        }
                    }
                }
            }
        }

        this._diagnosticCollection.set(document.uri, diagnostics);
        if (diagnostics.length > 0) {
            console.log(`[DbIntegrity] Found ${diagnostics.length} SQL conflicts in ${document.fileName}`);
            this._updateSidebar();
        }
    }

    public validateFile(document: vscode.TextDocument) {
        // [v20.3] Route SQL files to dedicated validator
        if (document.fileName.endsWith('.sql')) {
            return this.validateSqlFile(document);
        }

        // [Rule 2] Unknown/Init Status Safeguard
        if (this._tables.size === 0) {
            console.log('[DbIntegrity] Skipping validation: No schema loaded yet.');
            return;
        }

        // Only valid source files
        if (!document.fileName.match(/\.(ts|js|tsx|jsx)$/)) return;

        const text = document.getText();
        const diagnostics: vscode.Diagnostic[] = [];

        // [Rule 3] Strict Parse & Conflict Check
        // .from('table') -> check if table exists
        const fromRegex = /\.from\(['"]([^'"]+)['"]\)/g;
        let fromMatch;

        while ((fromMatch = fromRegex.exec(text)) !== null) {
            const rawTableName = fromMatch[1];

            // [Rule 1] Strict Equality Check (Normalized)
            const tableName = rawTableName.toLowerCase();

            // Calculate range
            const startPos = document.positionAt(fromMatch.index);
            const endPos = document.positionAt(fromMatch.index + fromMatch[0].length);
            const range = new vscode.Range(startPos, endPos);

            // 1. Table Existence Check
            if (!this._tables.has(tableName)) {

                // [Rule 3] Conflict Refining: Ignore if inside collision markers or comments?
                // Collision markers logic is complex without AST, but we can check the line content
                const lineContent = document.lineAt(startPos.line).text;
                if (lineContent.includes('<<<<') || lineContent.includes('====') || lineContent.includes('>>>>')) {
                    console.log('[DbIntegrity] Skipping conflict marker line:', startPos.line);
                    continue;
                }

                // [Rule 4] Debug Tracing
                console.log(`[Debug] Missing Table '${tableName}' detected at line ${startPos.line + 1}`);

                const diag = new vscode.Diagnostic(range, `[Critical Conflict] Table '${rawTableName}' does not exist in local schema.`, vscode.DiagnosticSeverity.Error);
                diag.source = 'Git Going Architect';
                diagnostics.push(diag);
            } else {
                // Table exists, check columns if .select() is chained
                const restOfLine = text.substring(fromMatch.index + fromMatch[0].length, Math.min(text.length, fromMatch.index + 200));
                const selectMatch = restOfLine.match(/\.select\(['"]([^'"]+)['"]\)/);

                if (selectMatch) {
                    const columnsRaw = selectMatch[1];
                    // Skip wildcard
                    if (columnsRaw !== '*') {
                        const columns = columnsRaw.split(',').map(c => c.trim().split(/\s+as\s+/i)[0]); // Handle aliases
                        const table = this._tables.get(tableName)!;

                        for (const col of columns) {
                            // Skip complex queries or unknown patterns
                            if (col.includes('(') || col.includes(':') || col.includes('.')) continue;

                            // [Rule 1] Strict Equality Check for Columns
                            // exact match: !table.columns.has(col)
                            if (!table.columns.has(col)) {
                                console.log(`[Debug] Missing Column '${col}' in Table '${tableName}' detected.`);

                                const diag = new vscode.Diagnostic(range, `[Potential Conflict] Column '${col}' not found in table '${tableName}'.`, vscode.DiagnosticSeverity.Warning);
                                diag.source = 'Git Going Architect';
                                diagnostics.push(diag);
                            }
                        }
                    }
                }
            }
        }

        this._diagnosticCollection.set(document.uri, diagnostics);
        this._updateSidebar();
    }

    private _updateSidebar() {
        // Calculate status based on diagnostics
        let errorCount = 0;
        let warningCount = 0;

        this._diagnosticCollection.forEach((uri, diagnostics) => {
            diagnostics.forEach(d => {
                if (d.severity === vscode.DiagnosticSeverity.Error) errorCount++;
                else if (d.severity === vscode.DiagnosticSeverity.Warning) warningCount++;
            });
        });

        // Add schema errors from parsing phase
        errorCount += this._schemaErrors.length;
        if (this._schemaErrors.length > 0) {
            console.log('[DbIntegrity] Schema Parse Errors:', this._schemaErrors.map(d => d.message));
        }

        const status = errorCount > 0 ? 'Critical' : (warningCount > 0 ? 'Warnings' : 'Healthy');
        console.log(`[DbIntegrity] Status Report: ${status} (Errors: ${errorCount}, Warnings: ${warningCount})`);

        const issues: any[] = [];
        this._diagnosticCollection.forEach((uri, diagnostics) => {
            diagnostics.forEach(d => {
                issues.push({
                    file: path.basename(uri.fsPath),
                    filePath: uri.fsPath, // [v20.3] Full path for navigation
                    message: d.message,
                    line: d.range.start.line, // 0-based for navigation
                    severity: d.severity === vscode.DiagnosticSeverity.Error ? 'error' : 'warning'
                });
            });
        });

        // Add schema errors
        this._schemaErrors.forEach(d => {
            issues.push({
                file: 'Schema',
                message: d.message,
                line: 0,
                severity: 'error'
            });
        });

        // Send summary to sidebar
        const report = {
            tables: Array.from(this._tables.keys()),
            types: Array.from(this._types.keys()),
            status: status,
            issues: issues
        };
        this._sidebarProvider.setDbIntegrityReport(report);
        this._syncToSupabase(report);
    }

    private async _syncToSupabase(report: any) {
        try {
            const { data: { user } } = await this._authManager.getUser();
            if (!user) return; // Silent return if not logged in

            const repoName = vscode.workspace.name || 'unknown-workspace';

            // Upsert report to Supabase
            const sb = await getSupabase();
            const { error } = await sb
                .from('integrity_reports')
                .upsert({
                    user_id: user.id,
                    repo_name: repoName,
                    status: report.status,
                    tables_count: report.tables.length,
                    types_count: report.types.length,
                    report_json: report,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'user_id, repo_name' });

            if (error) {
                console.error('[DbIntegrity] Sync failed:', error);
            } else {
                console.log('[DbIntegrity] Report synced to cloud.');
            }
        } catch (e) {
            console.error('[DbIntegrity] Sync error:', e);
        }
    }

    public getSchemaSummary(): string {
        let summary = "Project Database Schema Summary:\n";
        this._tables.forEach((table, name) => {
            summary += `- Table: ${name}\n`;
            summary += `  Columns: ${Array.from(table.columns.keys()).join(', ')}\n`;
            if (table.rlsEnabled) summary += `  RLS: Enabled\n`;
            if (table.policies && table.policies.length > 0) {
                summary += `  Policies: ${table.policies.join(', ')}\n`;
            }
            if (table.foreignKeys && table.foreignKeys.length > 0) {
                summary += `  Relationships: ${table.foreignKeys.join(', ')}\n`;
            }
        });
        return summary;
    }

    public async resolveDuplicate(document: vscode.TextDocument, range: vscode.Range, message: string) {
        // Parse table name from message "Duplicate table definition: 'tablename'..."
        const match = message.match(/'([^']+)'/);
        if (!match) return;
        const tableName = match[1];

        const existingTable = this._tables.get(tableName);
        if (!existingTable || !existingTable.fileUri) return;

        // Read the *other* file's definition
        const otherDoc = await vscode.workspace.openTextDocument(existingTable.fileUri);
        const otherLine = existingTable.line || 0;
        const otherLineText = otherDoc.lineAt(otherLine).text;

        const currentText = document.getText(range);
        const otherFileLabel = path.basename(existingTable.fileUri.fsPath);

        const conflictBlock = `<<<<<<< Current File
${currentText}
=======
${otherLineText} /* (Defined in ${otherFileLabel}:${otherLine + 1}) */
>>>>>>> ${otherFileLabel}`;

        const edit = new vscode.WorkspaceEdit();
        edit.replace(document.uri, range, conflictBlock);
        await vscode.workspace.applyEdit(edit);
    }
}
