/**
 * GitGoing Agent Parser
 * 
 * Isomorphic parsing logic that extracts issues and conflicts using standardized Regex patterns.
 * This runs identically in Browser and Node.js (VS Code) environments.
 */

import { SyncConflict, SyncIssue } from './schema';

export const PATTERNS = {
    relativeImport: /from\s+['"](\.\.\/)+'.*['"]'/g,
    legacyVar: /\bvar\b\s+/g,
    consoleLog: /console\.log\s*\(/g,
    anyType: /:\s*any\b/g,
    todoComment: /\/\/\s*TODO/g,
    conflictMarker: /<{4,}[\s\S]*?={4,}[\s\S]*?>{4,}/g,
    className: /className="([^"]+)"/g,
};

// [v13.12] Tailwind CSS utility class patterns to EXCLUDE from prefix requirement
const TAILWIND_PATTERNS = [
    /^(text|bg|border|p|m|w|h|min|max|flex|grid|gap|space|rounded|shadow|opacity|z|font|leading|tracking|hidden|block|inline|relative|absolute|fixed|sticky|top|bottom|left|right|cursor|overflow|transition|duration|ease|scale|rotate|translate|transform|animate|hover|focus|active|disabled|dark|sm|md|lg|xl|2xl)-/,
    /^(container|prose|aspect|sr-only)$/,
    /^(justify|items|content|self|place)-(start|end|center|between|around|evenly|stretch)$/,
];

function isTailwindClass(className: string): boolean {
    return TAILWIND_PATTERNS.some(pattern => pattern.test(className));
}

export function runLegacyParser(code: string): { conflicts: SyncConflict[], issues: SyncIssue[], fixedCode: string } {
    const conflicts: SyncConflict[] = [];
    const issues: SyncIssue[] = [];

    // 1. Detect Conflicts
    if (code.match(PATTERNS.conflictMarker)) {
        conflicts.push({
            severity: 'high',
            file: 'Input Code',
            line: 1,
            reason: 'Git merge conflict markers detected.',
            solution: 'Please resolve the merge conflicts manually before proceeding.'
        });
    }

    // 2. Apply fixes line by line
    const lines = code.split('\n');
    const fixedLines = lines.map((line: string, index: number) => {
        let fixedLine = line;

        // 2a. var -> let
        if (line.match(PATTERNS.legacyVar)) {
            issues.push({
                id: `legacy-var-${index}`,
                type: 'logic',
                line: index,
                message: 'Legacy Variable Declaration: "var" is function-scoped and can lead to hosting issues.',
                suggestion: 'Replaced with block-scoped "let" for safety.',
                match: 'var',
                startColumn: 0,
                endColumn: 0
            });
            fixedLine = fixedLine.replace(/\bvar\b/g, 'let');
        }

        // 2b. console.log -> commented
        if (line.match(PATTERNS.consoleLog) && !line.trim().startsWith('//')) {
            issues.push({
                id: `console-log-${index}`,
                type: 'best-practice',
                line: index,
                message: 'Production Cleanup: "console.log" should not be left in production code.',
                suggestion: 'Commented out to prevent performance impact.',
                match: 'console.log',
                startColumn: 0,
                endColumn: 0
            });
            fixedLine = fixedLine.replace(/console\.log/g, '// console.log');
        }

        // 2c. CSS Prefix Scrutiny - Excludes Tailwind classes
        const classMatch = fixedLine.match(/className="([^"]+)"/);
        if (classMatch) {
            const classes = classMatch[1].split(/\s+/);
            const badClasses = classes.filter((c: string) =>
                c &&
                !c.startsWith('gg-') &&
                !c.startsWith('vscode-') &&
                !isTailwindClass(c)
            );

            if (badClasses.length > 0) {
                issues.push({
                    id: `style-css-namespace-${index}`,
                    type: 'style',
                    line: index,
                    message: `CSS Namespace Violation: Custom classes (${badClasses.slice(0, 3).join(', ')}${badClasses.length > 3 ? '...' : ''}) need 'gg-' prefix`,
                    match: `className="..."`,
                    suggestion: 'Add "gg-" prefix to custom classes (Tailwind classes excluded)',
                    startColumn: 0,
                    endColumn: 0
                });

                // [v14.1] Actually fix the CSS by adding gg- prefix
                const prefixedClasses = classes.map(c => {
                    if (c.startsWith('gg-') || c.startsWith('vscode-') || isTailwindClass(c)) {
                        return c;
                    }
                    return `gg-${c}`;
                }).join(' ');
                fixedLine = fixedLine.replace(/className="[^"]+"/, `className="${prefixedClasses}"`);
            }
        }

        return fixedLine;
    });

    const fixedCode = fixedLines.join('\n');

    return {
        conflicts,
        issues,
        fixedCode
    };
}
