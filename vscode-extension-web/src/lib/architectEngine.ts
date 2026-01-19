/**
 * Architect Engine (Web Version)
 * 
 * Lightweight code analyzer for VS Code Web Extension.
 * No Node.js dependencies - runs purely in browser.
 */

export interface Issue {
    type: 'conflict' | 'style' | 'error';
    message: string;
    line: number;
    startColumn?: number;
    endColumn?: number;
    reasoning?: string;
    fix?: string;
}

export interface AnalysisResult {
    issues: Issue[];
    fixedCode?: string;
    summary?: string;
}

/**
 * Analyze code for common issues and conflicts
 */
export async function analyzeCode(code: string): Promise<AnalysisResult> {
    const issues: Issue[] = [];
    const lines = code.split('\n');
    let fixedCode = code;

    // 1. Detect Git Merge Conflict Markers
    const conflictPatterns = [
        { regex: /^<<<<<<</, type: 'conflict' as const, message: 'Git conflict marker: HEAD section start' },
        { regex: /^=======/, type: 'conflict' as const, message: 'Git conflict marker: separator' },
        { regex: /^>>>>>>>/, type: 'conflict' as const, message: 'Git conflict marker: incoming section end' }
    ];

    lines.forEach((line, lineNum) => {
        conflictPatterns.forEach(pattern => {
            if (pattern.regex.test(line)) {
                issues.push({
                    type: pattern.type,
                    message: pattern.message,
                    line: lineNum,
                    startColumn: 0,
                    endColumn: line.length,
                    reasoning: 'Unresolved merge conflict detected. You need to manually choose which version to keep.',
                    fix: '' // Requires manual intervention
                });
            }
        });

        // 2. Detect console.log statements (Style)
        if (/console\.(log|debug|info|warn|error)/.test(line)) {
            issues.push({
                type: 'style',
                message: 'Console statement detected',
                line: lineNum,
                startColumn: line.indexOf('console'),
                endColumn: line.length,
                reasoning: 'Console statements should be removed in production code.',
                fix: ''
            });
        }

        // 3. Detect TODO/FIXME comments
        if (/\/\/\s*(TODO|FIXME|HACK|XXX)/i.test(line)) {
            issues.push({
                type: 'style',
                message: 'Unresolved TODO/FIXME comment',
                line: lineNum,
                startColumn: line.indexOf('//'),
                endColumn: line.length,
                reasoning: 'This comment indicates incomplete work that should be addressed.'
            });
        }

        // 4. Detect unused imports (basic pattern)
        if (/^import\s+\{\s*\}\s+from/.test(line.trim())) {
            issues.push({
                type: 'error',
                message: 'Empty import statement',
                line: lineNum,
                startColumn: 0,
                endColumn: line.length,
                reasoning: 'This import does not bring in any identifiers.',
                fix: ''
            });
        }

        // 5. Detect debugger statements
        if (/^\s*debugger\s*;?\s*$/.test(line)) {
            issues.push({
                type: 'error',
                message: 'Debugger statement detected',
                line: lineNum,
                startColumn: line.indexOf('debugger'),
                endColumn: line.length,
                reasoning: 'Debugger statements should not be committed to version control.'
            });
        }
    });

    // Generate fixed code by removing conflict markers
    if (issues.some(i => i.type === 'conflict')) {
        // Simple fix: keep HEAD version when conflict detected
        const fixedLines: string[] = [];
        let inConflict = false;
        let keepingHead = false;

        lines.forEach(line => {
            if (/^<<<<<<</.test(line)) {
                inConflict = true;
                keepingHead = true;
                return;
            }
            if (/^=======/.test(line)) {
                keepingHead = false;
                return;
            }
            if (/^>>>>>>>/.test(line)) {
                inConflict = false;
                return;
            }
            if (!inConflict || keepingHead) {
                fixedLines.push(line);
            }
        });

        fixedCode = fixedLines.join('\n');
    }

    // Summary
    const conflictCount = issues.filter(i => i.type === 'conflict').length;
    const styleCount = issues.filter(i => i.type === 'style').length;
    const errorCount = issues.filter(i => i.type === 'error').length;

    let summary = '';
    if (issues.length === 0) {
        summary = '✅ No issues detected. Code is clean!';
    } else {
        summary = `Found ${issues.length} issue(s): ${conflictCount} conflicts, ${errorCount} errors, ${styleCount} style warnings.`;
    }

    return {
        issues,
        fixedCode: issues.length > 0 ? fixedCode : undefined,
        summary
    };
}
