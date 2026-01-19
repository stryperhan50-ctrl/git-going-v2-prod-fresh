/**
 * GitGoing Sync-Integrity Schema
 * 
 * Defines the strict structure for data exchange between Web, VS Code, and Chrome Extension.
 * This ensures that AI Agents (Gemini, Copilot) can reliably parse the data.
 */

export interface SyncIssue {
    id: string;
    type: 'conflict' | 'style' | 'error' | 'logic' | 'best-practice';
    message: string;
    line: number;
    startColumn: number;
    endColumn: number;
    match: string;
    suggestion?: string;
}

export interface SyncConflict {
    severity: 'high' | 'medium' | 'low';
    file: string;
    line: number;
    reason: string;
    solution: string;
}

export interface SyncAnalysisResult {
    // Quantum Data
    normalizedContent: string;
    hash: string;

    // Analysis Data
    fixedCode: string;
    conflicts: SyncConflict[];
    issues: SyncIssue[];

    // Metadata
    timestamp: number;
    environment: 'web' | 'vscode' | 'chrome';
    schemaVersion: '1.0.0';
}
