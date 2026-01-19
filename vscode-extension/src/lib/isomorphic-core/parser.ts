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
    // Unity-specific patterns
    unityGuid: /guid:\s*([a-f0-9]{32})/gi,
    unityBrokenRef: /\{fileID:\s*0\}/g,
    unityMissingScript: /m_Script:\s*\{fileID:\s*\d+,\s*guid:\s*[a-f0-9]+/gi,
    csharpTagCompare: /\.tag\s*==\s*["']/g,
    csharpDebugLog: /Debug\.Log\s*\(/g,
    csharpConsoleLog: /console\.log\s*\(/g,
    csharpMissingYield: /IEnumerator\s+\w+\s*\([^)]*\)\s*\{[^}]*\}/g,
    // Semantic YAML patterns
    unityYamlObject: /--- !u!(\d+) &(\d+)/g,
    unityComponentId: /m_Component:\n(?:\s*- component: {fileID: (\d+)}\n)+/g,
    unityPrefabInstance: /m_PrefabInstance: {fileID: (\d+)}/g,
    unityPrefabAsset: /m_PrefabAsset: {fileID: (\d+)}/g,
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

    // [Unity] Unity-specific analysis
    // 3a. C# Tag comparison using == instead of CompareTag
    const tagMatches = code.matchAll(/\.tag\s*==\s*["']([^"']+)["']/g);
    for (const match of tagMatches) {
        const lineNum = code.substring(0, match.index).split('\n').length - 1;
        issues.push({
            id: `unity-tag-compare-${lineNum}`,
            type: 'best-practice',
            line: lineNum,
            message: `Unity Performance: Use CompareTag("${match[1]}") instead of .tag == "${match[1]}"`,
            suggestion: `Replace with: CompareTag("${match[1]}")`,
            match: match[0],
            startColumn: 0,
            endColumn: match[0].length
        });
    }

    // 3b. C# console.log (JS syntax in C#)
    const jsConsoleMatches = code.matchAll(/console\.log\s*\(/g);
    for (const match of jsConsoleMatches) {
        const lineNum = code.substring(0, match.index).split('\n').length - 1;
        conflicts.push({
            severity: 'high',
            file: 'Input Code',
            line: lineNum,
            reason: 'JavaScript syntax "console.log" used in C# file',
            solution: 'Replace with Debug.Log() for Unity'
        });
    }

    // 3c. Broken fileID references in Unity YAML
    const brokenRefMatches = code.matchAll(/\{fileID:\s*0\}/g);
    let brokenRefCount = 0;
    for (const match of brokenRefMatches) {
        brokenRefCount++;
        if (brokenRefCount <= 3) { // Limit to first 3 to avoid spam
            const lineNum = code.substring(0, match.index).split('\n').length - 1;
            issues.push({
                id: `unity-broken-ref-${lineNum}`,
                type: 'error',
                line: lineNum,
                message: 'Unity Broken Reference: fileID: 0 indicates a missing or broken component',
                suggestion: 'Reassign the component reference in Unity Inspector',
                match: match[0],
                startColumn: 0,
                endColumn: match[0].length
            });
        }
    }
    if (brokenRefCount > 3) {
        issues.push({
            id: 'unity-broken-ref-summary',
            type: 'error',
            line: 0,
            message: `Unity: ${brokenRefCount} broken references (fileID: 0) found in total`,
            suggestion: 'Open in Unity and fix missing component assignments',
            match: '{fileID: 0}',
            startColumn: 0,
            endColumn: 0
        });
    }

    // 3d. GUID extraction for duplicate detection (collect only)
    const guidMatches = code.matchAll(/guid:\s*([a-f0-9]{32})/gi);
    const guids: string[] = [];
    for (const match of guidMatches) {
        guids.push(match[1].toLowerCase());
    }

    // 3e. Semantic YAML Detection: Duplicate Object IDs
    const objectIdMatches = code.matchAll(/--- !u!\d+ &(\d+)/g);
    const seenObjectIds = new Set<string>();
    for (const match of objectIdMatches) {
        const id = match[1];
        if (seenObjectIds.has(id)) {
            const lineNum = code.substring(0, match.index).split('\n').length - 1;
            conflicts.push({
                severity: 'high',
                file: 'Input Code',
                line: lineNum,
                reason: `Unity Semantic Conflict: Duplicate Object ID (&${id}) found. This will corrupt the file in Unity.`,
                solution: 'Ensure all object IDs in the YAML file are unique.'
            });
        }
        seenObjectIds.add(id);
    }

    // 3f. Semantic YAML Detection: Broken Prefab Overrides
    const hasPrefabInstance = code.includes('m_PrefabInstance: {fileID:');
    const hasPrefabAsset = code.includes('m_PrefabAsset: {fileID:');
    if (hasPrefabInstance && !hasPrefabAsset && code.includes('m_CorrespondingSourceObject:')) {
        conflicts.push({
            severity: 'high',
            file: 'Input Code',
            line: 0,
            reason: 'Unity Semantic Conflict: Prefab instance detected without corresponding asset reference.',
            solution: 'Re-apply or revert prefab overrides in the Unity Inspector.'
        });
    }

    // 3g. Semantic YAML Detection: Duplicate Components in same Object
    // Note: Simple regex-based multi-line detection for local analysis
    const componentBlockMatches = code.matchAll(/m_Component:\n((\s*- component: {fileID: \d+}\n)+)/g);
    for (const match of componentBlockMatches) {
        const componentLines = match[1].trim().split('\n');
        const seenComponentIds = new Set<string>();
        for (const line of componentLines) {
            const idMatch = line.match(/fileID: (\d+)/);
            if (idMatch) {
                const id = idMatch[1];
                if (id !== '0' && seenComponentIds.has(id)) {
                    const lineNum = code.substring(0, match.index).split('\n').length - 1;
                    issues.push({
                        id: `unity-duplicate-component-${id}-${lineNum}`,
                        type: 'error',
                        line: lineNum,
                        message: `Unity Semantic Issue: Duplicate Component Reference (fileID: ${id}) in same object.`,
                        suggestion: 'Remove redundant component entry in YAML.',
                        match: line.trim(),
                        startColumn: 0,
                        endColumn: 0
                    });
                }
                seenComponentIds.add(id);
            }
        }
    }
    // Note: Duplicate GUID detection requires cross-file analysis (done at service level)

    return {
        conflicts,
        issues,
        fixedCode
    };
}
