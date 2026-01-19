import {
    generateQuantum,
    verifyQuantum,
    AnalysisResult,
    Conflict,
    Issue,
    StructureIssue
} from './isomorphic-core';
import { analyzeWithGroq, isGroqConfigured } from './groqClient';
import type * as ts from 'typescript';

export type { AnalysisResult, Issue, Conflict, StructureIssue };

// --- REGEX ANALYSIS ---

const PATTERNS = {
    relativeImport: /from\s+['"](\.\.\/)+.*['"]/g,
    legacyVar: /\bvar\b\s+/g,
    consoleLog: /console\.log\s*\(/g,
    anyType: /:\s*any\b/g,
    todoComment: /\/\/\s*TODO/g,
    conflictMarker: /<{4,}[\s\S]*?={4,}[\s\S]*?>{4,}/g,
};

function runRegexAnalysis(code: string): Partial<AnalysisResult> {
    const conflicts: Conflict[] = [];
    let fixedCode = code;

    if (code.match(PATTERNS.conflictMarker)) {
        conflicts.push({
            severity: 'high',
            file: 'Input Code',
            line: 1,
            reason: 'Git merge conflict markers detected.',
            solution: 'Please resolve the merge conflicts manually before proceeding.'
        });
    }

    // NOTE: This is a simplified version. In a real scenario, more detailed regex fixes would be here.
    // For this unification, we prioritize AST and AI, using regex as a fallback/supplement.

    return {
        conflicts,
        fixedCode
    };
}


// --- AST ANALYSIS ---

async function analyzeWithAST(code: string): Promise<{ fixedCode: string; issues: Issue[] }> {
    // Guard to ensure this only runs in a Node.js environment
    if (typeof process === 'undefined' || !process.versions || !process.versions.node) {
        return { fixedCode: code, issues: [] };
    }

    const ts = await import('typescript');
    const sourceFile = ts.createSourceFile('temp.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const issues: Issue[] = [];
    const edits: { start: number; end: number; text: string }[] = [];

    const visit = (node: ts.Node) => {
        if (ts.isVariableStatement(node) && (node.declarationList.flags & ts.NodeFlags.BlockScoped) === 0) {
            const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
            issues.push({ id: Math.random().toString(), type: 'style', message: 'Use of "var" is deprecated', line: line + 1, startColumn: node.getStart(), endColumn: node.getEnd(), match: 'var' });
            const varKeyword = node.declarationList.getChildAt(0);
            edits.push({ start: varKeyword.getStart(), end: varKeyword.getEnd(), text: 'let' });
        }
        if (ts.isCallExpression(node) && node.expression.getText(sourceFile) === 'console.log') {
            if (ts.isExpressionStatement(node.parent)) {
                const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
                issues.push({ id: Math.random().toString(), type: 'style', message: 'console.log detected', line: line + 1, startColumn: node.getStart(), endColumn: node.getEnd(), match: 'console.log' });
                edits.push({ start: node.parent.getStart(), end: node.parent.getEnd(), text: `// [ARCHITECT] Removed: ${node.parent.getText(sourceFile)}` });
            }
        }
        ts.forEachChild(node, visit);
    };

    visit(sourceFile);

    edits.sort((a, b) => b.start - a.start).forEach(e => {
        code = code.slice(0, e.start) + e.text + code.slice(e.end);
    });

    return { fixedCode: code, issues };
}

// --- MAIN ANALYSIS FUNCTION ---

export async function analyzeCode(code: string, context: string = ''): Promise<AnalysisResult> {
    const { normalizedContent, hash } = await generateQuantum(code);

    let fixedCode = normalizedContent;
    let issues: Issue[] = [];
    let conflicts: Conflict[] = [];
    let analysisMessage = 'Analysis complete.';

    // 1. AST Analysis (Safe, local)
    try {
        const astResult = await analyzeWithAST(fixedCode);
        fixedCode = astResult.fixedCode;
        issues = issues.concat(astResult.issues);
        analysisMessage = 'Completed AST analysis.';
    } catch (e) {
        console.warn('AST analysis failed.', e);
    }

    // 2. AI Analysis (Groq)
    if (isGroqConfigured()) {
        try {
            const aiResult = await analyzeWithGroq(fixedCode, context);
            if (aiResult.fixedCode) fixedCode = aiResult.fixedCode;
            conflicts = conflicts.concat(aiResult.conflicts || []);
            issues = issues.concat(aiResult.issues || []);
            analysisMessage += ' Completed AI analysis.';
        } catch (e) {
            console.warn('Groq analysis failed, falling back to regex.', e);
            // 3. Regex as fallback
            const regexResult = runRegexAnalysis(fixedCode);
            if (regexResult.fixedCode) fixedCode = regexResult.fixedCode;
            conflicts = conflicts.concat(regexResult.conflicts || []);
            analysisMessage += ' Completed fallback Regex analysis.';
        }
    } else {
        // 3. Regex as standard
        const regexResult = runRegexAnalysis(fixedCode);
        if (regexResult.fixedCode) fixedCode = regexResult.fixedCode;
        conflicts = conflicts.concat(regexResult.conflicts || []);
        analysisMessage += ' Completed standard Regex analysis.';
    }


    const finalResult: AnalysisResult = {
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
    };

    if (isGroqConfigured()) {
        try {
            const aiResult = await analyzeWithGroq(fixedCode, context);
            if (aiResult.integration?.commitMessage) {
                finalResult.integration.commitMessage = aiResult.integration.commitMessage;
            }
        } catch (e) {
            console.warn('Groq meta-analysis failed.');
        }
    }

    return finalResult;
}

export { verifyQuantum };