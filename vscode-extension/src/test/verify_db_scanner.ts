
import { SchemaParser } from '../lib/db/schemaParser';

async function testScannerAccuracy() {
    const parser = new SchemaParser();

    const stressSql = `
-- 1. Table with complex types
CREATE TABLE IF NOT EXISTS stress_test_complex (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    title varchar(255) NOT NULL,
    metadata jsonb,
    created_at timestamptz DEFAULT now(),
    is_active bool DEFAULT true,
    price numeric(10,2)
);

-- 2. Shadow Conflict: Define table already existing in another file
CREATE TABLE github_repositories (
    id uuid PRIMARY KEY,
    name text
);

-- 3. Reference error (Non-existent table)
CREATE TABLE stress_reference (
    id serial PRIMARY KEY,
    user_id uuid REFERENCES non_existent_table(id)
);
    `;

    console.log('[Test] Parsing Stress SQL...');
    const tables = parser.parseSql(stressSql);

    console.log(`[Test] Found ${tables.length} tables.`);

    tables.forEach(t => {
        console.log(`- Table: ${t.name} (${t.columns.size} columns)`);
        if (t.name === 'stress_test_complex') {
            const expectedCols = ['id', 'title', 'metadata', 'created_at', 'is_active', 'price'];
            expectedCols.forEach(c => {
                if (t.columns.has(c)) {
                    console.log(`  [Pass] Column ${c} detected.`);
                } else {
                    console.error(`  [Fail] Column ${c} NOT detected.`);
                }
            });
        }
    });

    // Verify Conflict Detection Logic (Simulation)
    const tableMap = new Map();
    // Simulate pre-existing table
    tableMap.set('github_repositories', { name: 'github_repositories', fileUri: { fsPath: 'migration_001.sql' } });

    console.log('[Test] Simulating Shadow Conflict Detection...');
    tables.forEach(t => {
        const tableName = t.name.toLowerCase();
        if (tableMap.has(tableName)) {
            console.log(`[Diagnostic] CRITICAL: Shadow Conflict detected for '${tableName}'!`);
        }
    });

    console.log('[Test] Simulating Reference Check...');
    const allTableNames = tables.map(t => t.name.toLowerCase()).concat(Array.from(tableMap.keys()));

    // Simple check for REFERENCES non_existent_table
    if (stressSql.includes('REFERENCES non_existent_table')) {
        if (!allTableNames.includes('non_existent_table')) {
            console.log(`[Diagnostic] WARNING: Reference to 'non_existent_table' failed (Table not found).`);
        }
    }
}

testScannerAccuracy();
