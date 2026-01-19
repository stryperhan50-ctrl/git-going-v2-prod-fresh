
// import * as ts from 'typescript'; // [ANTI-GRAVITY] Stripped for size optimization (< 2MB)
import { generateQuantum, verifyQuantum, DataQuantum } from './isomorphic-core';
import { GitHubModelsClient } from './githubModelsClient';
import { runLegacyParser } from './isomorphic-core/parser';

// --- TYPE DEFINITIONS ---

interface Conflict {
    severity: 'high' | 'medium' | 'low';
    file: string;
    line: number;
    reason: string;
    solution: string;
}

interface StructureIssue {
    type: string;
    description: string;
    affected: string[];
    fix: string;
}

export interface Issue {
    id: string;
    type: 'conflict' | 'style' | 'error' | 'logic' | 'best-practice';
    message: string;
    reasoning?: string; // [v16.0] Basis for the modification
    line: number;
    startColumn: number;
    endColumn: number;
    match: string;
    suggestion?: string;
}

export interface AnalysisResult extends DataQuantum {
    conflicts: Conflict[];
    structureIssues: StructureIssue[];
    issues: Issue[];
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
    };
    fixedCode: string;
}

// --- MAIN ANALYSIS FUNCTION ---

export async function analyzeCode(code: string, context: string = '', githubToken?: string): Promise<AnalysisResult> {
    const { normalizedContent, hash } = await generateQuantum(code);

    let fixedCode = normalizedContent;
    let issues: Issue[] = [];
    let conflicts: Conflict[] = [];
    let analysisMessage = 'Analysis complete.';

    const buildResult = (): AnalysisResult => ({
        normalizedContent,
        hash,
        fixedCode,
        conflicts,
        issues,
        structureIssues: [], // Placeholder
        consistency: {
            style: {
                status: issues.length > 0 ? 'warning' : 'good',
                issues: issues.map(i => `${i.line}: ${i.message}`),
                recommendation: 'Review changes',
            },
            dependencies: {
                status: 'unknown',
                message: analysisMessage,
                versions: {},
            },
        },
        integration: {
            targetBranch: 'feature/architect-patch',
            reason: 'Automated code analysis and improvement.',
            commitMessage: 'refactor: Apply automated code analysis fixes.',
        },
    });

    // 1. [ANTI-GRAVITY] Local Regex Analysis (Replaces Heavy AST)
    // Runs instantly on all files to catch basic issues (var, console.log, etc.)
    try {
        const regexResult = runLegacyParser(fixedCode);
        if (regexResult.fixedCode) fixedCode = regexResult.fixedCode;

        // Map Regex conflicts/issues to Extension format
        if (regexResult.conflicts) {
            conflicts = conflicts.concat(regexResult.conflicts.map(c => ({
                ...c,
                line: c.line > 0 ? c.line - 1 : 0
            })));
        }
        if (regexResult.issues) {
            issues = issues.concat(regexResult.issues.map(i => ({
                ...i,
                line: i.line > 0 ? i.line - 1 : 0
            })));
        }
        analysisMessage = 'Completed Local Regex analysis.';
    } catch (e) {
        console.warn('Local Regex analysis failed.', e);
    }


    // 2. AI Analysis: GitHub Models API Only
    if (githubToken) {
        try {
            const { AntiGravityService } = await import('../services/antigravity');
            const isAG = await AntiGravityService.isAntiGravityProject();
            let finalContext = context;
            if (isAG) {
                console.log('[Anti-Gravity] Specialization Mode Activated via GitHub AI.');
                finalContext = `${AntiGravityService.getSpecializedPrompt()}\n\n${context}`;
            }

            const isUnity = await AntiGravityService.isUnityProject();
            if (isUnity) {
                console.log('[Unity] Injecting Unity Architectural Scrutiny focus...');
                finalContext = `[RESOURCE: UNITY_ENGINE_SPEC]
Focus on: 
1. GUID Conflicts in .meta or .prefab
2. Missing/Broken Component References
3. Geometric/Transform overlaps in Scene/Prefab hierarchies
4. Script serialization issues in MonoBehaviour
\n\n${finalContext}`;
            }

            const aiResult = await GitHubModelsClient.analyze(fixedCode, finalContext, githubToken);
            // Merge AI results if available
            if (aiResult.fixedCode) fixedCode = aiResult.fixedCode;

            // Map AI conflicts (high severity)
            if (aiResult.conflicts) {
                conflicts = conflicts.concat(aiResult.conflicts.map((c: any) => ({
                    ...c,
                    line: c.line > 0 ? c.line - 1 : 0
                })));
            }

            // Map AI issues (style, logic, etc.)
            if (aiResult.issues) {
                issues = issues.concat(aiResult.issues.map((i: any) => ({
                    ...i,
                    line: i.line > 0 ? i.line - 1 : 0
                })));
            }

            analysisMessage += isAG ? ' Completed Anti-Gravity GitHub AI analysis.' : ' Completed GitHub AI analysis.';
        } catch (e) {
            console.warn('GitHub AI analysis failed, falling back to regex.', e);
            // 3. Regex as fallback
            const regexResult = runLegacyParser(fixedCode);
            if (regexResult.fixedCode) fixedCode = regexResult.fixedCode;
            conflicts = conflicts.concat((regexResult.conflicts as Conflict[] || []).map(c => ({
                ...c,
                line: c.line > 0 ? c.line - 1 : 0
            })));
            issues = issues.concat((regexResult.issues || []).map(i => ({
                ...i,
                line: i.line > 0 ? i.line - 1 : 0
            })));
            analysisMessage += ' Completed fallback Regex analysis.';
        }
    } else {
        // 3. Regex as standard
        const regexResult = runLegacyParser(fixedCode);
        if (regexResult.fixedCode) fixedCode = regexResult.fixedCode;
        conflicts = conflicts.concat((regexResult.conflicts as Conflict[] || []).map(c => ({
            ...c,
            line: c.line > 0 ? c.line - 1 : 0
        })));
        issues = issues.concat((regexResult.issues || []).map(i => ({
            ...i,
            line: i.line > 0 ? i.line - 1 : 0
        })));
        analysisMessage += ' Completed standard Regex analysis.';
    }

    return buildResult();
}

export { verifyQuantum };