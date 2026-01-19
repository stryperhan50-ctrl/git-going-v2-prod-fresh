/**
 * GitGoing Sync-Integrity Schema
 * 
 * Defines the strict structure for data exchange between Web, VS Code, and Chrome Extension.
 * This ensures that AI Agents (Gemini, Copilot) can reliably parse the data.
 */

// DataQuantum moved here to prevent circular dependency
export interface DataQuantum {
    normalizedContent: string;
    hash: string;
}

export interface Issue {
    id: string;
    type: 'conflict' | 'style' | 'error';
    message: string;
    line: number;
    startColumn: number;
    endColumn: number;
    match: string;
    suggestion?: string;
}

export interface Conflict {
    severity: 'high' | 'medium' | 'low';
    file: string;
    line: number;
    reason: string;
    solution: string;
}

export interface StructureIssue {
    type: string;
    description: string;
    affected: string[];
    fix: string;
}

export interface AnalysisResult extends DataQuantum {
    // Quantum Data (inherited)
    // normalizedContent: string; 
    // hash: string;

    // Analysis Data
    fixedCode: string;
    conflicts: Conflict[];
    issues: Issue[];
    structureIssues: StructureIssue[];

    // Advanced Metadata
    consistency: {
        style: {
            status: string;
            issues: string[];
            recommendation: string;
        };
        dependencies: {
            status: string;
            message: string;
            versions: Record<string, string>;
        };
    };
    integration: {
        targetBranch: string;
        reason: string;
        commitMessage: string;
        suggestedPath?: string;
        actionItems?: string[];
    };
}

// Re-export for backward compatibility if needed, but AnalysisResult is the main one now.
export type SyncAnalysisResult = AnalysisResult;
export type SyncIssue = Issue;
export type SyncConflict = Conflict;

