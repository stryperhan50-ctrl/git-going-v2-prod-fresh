import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import Groq from 'npm:groq-sdk'
// [APOLLON ADDED] Import Supabase client
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Types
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

interface ActionItem {
    priority: number;
    title: string;
    code: string;
}

interface AnalysisResult {
    conflicts: Conflict[];
    structureIssues: StructureIssue[];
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
        actionItems: ActionItem[];
    };
    fixedCode: string;
    // [APOLLON ADDED] Allow 'total severity score' field directly returned by Groq/AI (optional)
    total_score?: number;
}

// Regex Patterns
const PATTERNS = {
    relativeImport: /from\s+['"](\.\.\/)+.*['"]/g,
    legacyVar: /\bvar\b\s+/g,
    consoleLog: /console\.log\s*\(/g,
    anyType: /:\s*any\b/g,
    todoComment: /\/\/\s*TODO/g,
    unsafeStorage: /(?:localStorage|sessionStorage)\.(?:set|get)Item\s*\(\s*['"](data|user|token|config|key|settings|cache|items)['"]/,
    genericCSS: /\.(container|button|btn|card|header|footer|wrapper|title|text|row|col|active|disabled|hidden|modal|tooltip)\s*\{/,
    htmlIdConflict: /id=['"](app|main|header|footer|content|form|search|nav|menu|loading|error)['"]/,
    inlineEvent: /\son(click|change|submit|mouseover|mouseout|keydown|keyup)\s*=/
};

// Helper: Resolve Git Conflicts
const resolveConflictBlocks = (code: string, conflicts: Conflict[]): string => {
    const conflictPattern = /<<<<<<<[\s\S]*?=======([\s\S]*?)>>>>>>>[^\n]*\n?/g;
    if (code.match(conflictPattern)) {
        conflicts.push({
            severity: 'high',
            file: 'Input Code',
            line: 1,
            reason: 'Git merge conflict markers detected',
            solution: 'Auto-accept incoming changes'
        });
    }
    return code.replace(conflictPattern, (_, incoming) => {
        return `// [ARCHITECT] Auto-resolved Conflict (Accepted Incoming)\n${incoming}`;
    });
};

// Core Regex Analysis Logic (Ported)
const runRegexAnalysis = (code: string): AnalysisResult => {
    const conflicts: Conflict[] = [];
    const styleIssues: string[] = [];

    const conflictResolvedCode = resolveConflictBlocks(code, conflicts);
    const lines = conflictResolvedCode.split('\n');

    const fixedLines = lines.map((line, index) => {
        let fixedLine = line;
        const lineNum = index + 1;

        if (line.match(PATTERNS.relativeImport)) {
            conflicts.push({ severity: 'high', file: 'Input Code', line: lineNum, reason: 'Relative import path detected (../../)', solution: 'Convert to absolute path (@/)' });
            fixedLine = fixedLine.replace(/(\.\.\/)+/g, '@/');
        }
        if (line.match(PATTERNS.legacyVar)) {
            conflicts.push({ severity: 'medium', file: 'Input Code', line: lineNum, reason: 'Legacy var keyword usage', solution: 'Replace with let/const' });
            fixedLine = fixedLine.replace(/\bvar\b/g, 'let');
        }
        if (line.match(PATTERNS.consoleLog) && !line.trim().startsWith('//')) {
            conflicts.push({ severity: 'low', file: 'Input Code', line: lineNum, reason: 'console.log remaining risk', solution: 'Comment out' });
            fixedLine = fixedLine.replace(/console\.log/g, '// [ARCHITECT] console.log');
        }
        if (line.match(PATTERNS.anyType)) {
            styleIssues.push(`Line ${lineNum}: Avoid 'any' type usage`);
            fixedLine = fixedLine.replace(/:\s*any/g, ': unknown /* [ARCHITECT] Type fixed */');
        }
        if (line.match(PATTERNS.unsafeStorage)) {
            conflicts.push({ severity: 'high', file: 'Input Code', line: lineNum, reason: 'Generic LocalStorage key with high conflict risk', solution: 'Use unique key (e.g., myApp_v1_User)' });
            fixedLine = fixedLine.replace(/['"](data|user|token|config|key|settings)['"]/, "'gitgoing_$1'");
        }
        if (line.match(PATTERNS.genericCSS) || line.match(/(class(?:Name)?)=(['\"])([^'"]*)\b/)) {
            // [v13.12] CSS class detection with Tailwind exclusion
            const classMatch = line.match(/className="([^"]+)"/);
            if (classMatch) {
                const classes = classMatch[1].split(/\s+/);
                // Tailwind pattern: text-, bg-, p-, m-, w-, h-, flex-, etc.
                const isTailwind = (c: string) => /^(text|bg|border|p|m|w|h|min|max|flex|grid|gap|space|rounded|shadow|opacity|z|font|leading|tracking|hidden|block|inline|relative|absolute|fixed|sticky|top|bottom|left|right|cursor|overflow|transition|duration|ease|scale|rotate|translate|transform|animate|hover|focus|active|disabled|dark|sm|md|lg|xl|2xl)-/.test(c) || /^(container|prose|aspect|sr-only)$/.test(c);

                const badClasses = classes.filter(c => c && !c.startsWith('gg-') && !c.startsWith('vscode-') && !isTailwind(c));
                if (badClasses.length > 0) {
                    conflicts.push({
                        severity: 'medium',
                        file: 'Input Code',
                        line: lineNum,
                        reason: `CSS namespace violation: Custom classes (${badClasses.slice(0, 3).join(', ')}${badClasses.length > 3 ? '...' : ''}) need gg- prefix`,
                        solution: 'Add gg- prefix (Tailwind classes excluded)'
                    });
                    // Apply fix: add gg- prefix only to non-Tailwind, non-prefixed classes
                    const prefixedClasses = classes.map(c => {
                        if (c.startsWith('gg-') || c.startsWith('vscode-') || isTailwind(c)) return c;
                        return `gg-${c}`;
                    }).join(' ');
                    fixedLine = fixedLine.replace(/className="[^"]+"/, `className="${prefixedClasses}"`);
                }
            } else {
                // Legacy CSS selector style (e.g., .container { })
                conflicts.push({ severity: 'medium', file: 'Input Code', line: lineNum, reason: 'Generic CSS class name usage (style pollution risk)', solution: 'Use BEM or gg- prefix' });
                fixedLine = fixedLine.replace(/\.(container|button|btn|card|row|col|header|footer|wrapper)/g, '.gg-$1');
            }
        }
        if (line.match(/^(const|let|var)\s+\w+\s*=/)) {
            // Heuristic for global scope
            conflicts.push({ severity: 'medium', file: 'Input Code', line: lineNum, reason: 'Global variable declaration detected (Global Scope Pollution)', solution: 'Move to IIFE or module scope' });
        }
        if (line.match(PATTERNS.htmlIdConflict)) {
            conflicts.push({ severity: 'medium', file: 'Input Code', line: lineNum, reason: 'Generic HTML ID with conflict risk', solution: 'Use unique ID (e.g., #gg-app)' });
            fixedLine = fixedLine.replace(/id=['"](app|main|header|footer|content|form|search|nav|menu|loading|error)['"]/, 'id="gg-$1"');
        }
        if (!line.includes('/* [ARCHITECT] Use addEventListener */')) {
            if (line.match(/\son(click|change|submit|mouseover|mouseout|keydown|keyup)\s*=\s*(['"])/)) {
                conflicts.push({ severity: 'low', file: 'Input Code', line: lineNum, reason: 'Avoid inline event handlers', solution: 'Use addEventListener' });
                fixedLine = fixedLine.replace(/\son(click|change|submit|mouseover|mouseout|keydown|keyup)\s*=\s*(['"])(.*?)\2/g, ' on$1=$2$3; /* [ARCHITECT] Use addEventListener */$2');
            } else if (line.match(PATTERNS.inlineEvent)) {
                conflicts.push({ severity: 'low', file: 'Input Code', line: lineNum, reason: 'Avoid inline event handlers (JSX)', solution: 'Use addEventListener or React handlers' });
            }
        }

        return fixedLine;
    });

    const fixedCode = fixedLines.join('\n');
    let finalCode = fixedCode;

    // IIFE Check
    const isWrapped = /^\s*\(\s*function/.test(finalCode) || /^\s*\(\s*\(\s*\)\s*=>/.test(finalCode);
    if (!isWrapped) {
        conflicts.push({ severity: 'high', file: 'Input Code', line: 1, reason: 'Global scope pollution risk (IIFE not used)', solution: 'Wrap with Immediately Invoked Function Expression (IIFE)' });
        finalCode = `(function() {\n    'use strict';\n\n${fixedCode.split('\n').map(l => '    ' + l).join('\n')}\n})();`;
    }

    const changes = conflicts.map(c => `- ${c.reason}`).join('\n');
    const hasChanges = conflicts.length > 0 || styleIssues.length > 0;

    return {
        conflicts,
        structureIssues: [],
        consistency: {
            style: {
                status: styleIssues.length > 0 ? 'warning' : 'good',
                issues: styleIssues,
                recommendation: styleIssues.length > 0 ? 'Strict Mode compliance required (type safety)' : 'Good status'
            },
            dependencies: { status: 'unknown', message: 'Regex engine analysis completed', versions: {} }
        },
        integration: {
            targetBranch: 'feature/architect-patch',
            reason: 'Rule-based automatic fixes applied (Regex Engine)',
            commitMessage: hasChanges ? `refactor: Apply architecture rule compliance patch\n\n[Auto-fix summary]\n${changes}` : `refactor: Code style consistency check (no changes)`,
            actionItems: []
        },
        fixedCode: finalCode
    };
};
// End of runRegexAnalysis

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    // [APOLLON ADDED] Supabase Client and Auth setup
    const authHeader = req.headers.get('Authorization');
    const supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        // Required for header-based authentication in Edge Functions
        { global: { headers: { Authorization: authHeader || '' } } }
    );

    // [APOLLON ADDED] Variables for extracting user ID and feature type
    let userId: string | null = null;
    let featureType: string = 'ConflictResolution'; // Default value

    try {
        const body = await req.json();
        const { code, context, feature_type } = body;

        // [APOLLON ADDED] Set feature type
        if (feature_type) {
            featureType = feature_type;
        }

        // [APOLLON ADDED] Get user authentication info (required for DB recording)
        // If authHeader is empty or invalid, getUser() might return error, but we treat it as no user.
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        userId = user?.id || null;

        if (authError && featureType !== 'LiveDemo') {
            console.warn("Auth check failed:", authError.message);
        }

        if (!userId && featureType !== 'LiveDemo') {
            throw new Error("User authentication info not found. Login required for DB recording.");
        }

        // [APOLLON ADDED] Map feature_type to action_type for quota tracking
        const getActionType = (fType: string): string => {
            switch (fType) {
                case 'LiveDemo':
                case 'ConflictResolution':
                    return 'analyze_code';
                case 'FixIssue':
                    return 'fix_issue';
                case 'RepoScan':
                    return 'repo_scan';
                case 'DeepInsight':
                    return 'deep_insight';
                default:
                    return 'analyze_code';
            }
        };

        const actionType = getActionType(featureType);

        // [APOLLON ADDED] Quota validation logic
        let isAllowed = true;
        let quotaError = null;

        if (featureType !== 'LiveDemo') {
            const { data, error } = await supabase.rpc('check_quota', { p_action_type: actionType });
            isAllowed = data;
            quotaError = error;
        }

        if (quotaError) {
            console.error("Quota check failed:", quotaError.message);
        }

        if (isAllowed === false) {
            return new Response(
                JSON.stringify({
                    error: "QUOTA_EXCEEDED",
                    message: `Monthly quota for ${actionType} exceeded. Please upgrade to Pro.`
                }),
                { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
        }

        let result: AnalysisResult;

        // [v21.0] MISSION RECOVERY: Re-enable AI analysis for VS Code triggers
        // Unity and SQL require deep architectural reasoning that Regex cannot provide.
        if (featureType === 'ConflictResolution_VSCode' || featureType === 'DeepInsight') {
            console.log("🧠 Invoking AI Intelligence (Groq/GitHub) for architectural scrutiny...");

            // For now, if we don't have a reliable Groq key in env, fallback to regex 
            // but in production, this should call the AI engine.
            const groqKey = Deno.env.get('GROQ_API_KEY');
            if (groqKey) {
                try {
                    const groq = new Groq({ apiKey: groqKey });
                    const chatCompletion = await groq.chat.completions.create({
                        messages: [
                            {
                                role: 'system', content: `You are GitGoing Architect, an AI specialized in code integrity and merge conflict resolution.
Always return valid JSON according to the GitGoing schema.
Strict Mode: Output ONLY JSON. No explanations outside the JSON.
Unity Support: If you see YAML/prefab content, check for GUID conflicts and broken refs.` },
                            { role: 'user', content: `Analyze this code and provide fixes:\n\nCODE:\n${code}\n\nCONTEXT:\n${context}` }
                        ],
                        model: 'mixtral-8x7b-32768',
                        temperature: 0.1,
                        response_format: { type: 'json_object' }
                    });

                    const responseText = chatCompletion.choices[0]?.message?.content || '{}';
                    result = JSON.parse(responseText) as AnalysisResult;
                } catch (aiErr) {
                    console.error("AI Analysis failed, falling back to Regex:", aiErr);
                    result = runRegexAnalysis(code);
                }
            } else {
                console.warn("GROQ_API_KEY missing, using Regex fallback.");
                result = runRegexAnalysis(code);
            }
        } else {
            // Live Demo or other features still use Regex for speed and safety
            console.log("⚙️ Running Regex-Only Analysis (Standard Flow)...");
            result = runRegexAnalysis(code);
        }

        // -------------------------------------------------------------------
        // [APOLLON ADDED] Stage 2: Log usage and return quota status
        // -------------------------------------------------------------------

        // DB recording (usage_logs table via log_usage RPC)
        let usageStatus = null;
        if (userId) { // Only log if we have a user (or for LiveDemo if we simply skip logging for guests)
            const { data, error: logError } = await supabase.rpc('log_usage', {
                p_action_type: actionType,
                p_target_file: 'Web UI / Live Demo',
                p_issues_found: result.conflicts.length
            });
            usageStatus = data;
            if (logError) {
                console.error("DB recording failed. Data collection issue occurred:", logError.message);
            }
        }

        // Attach usage status to response
        const finalResult = {
            ...result,
            quota: usageStatus || null
        };

        return new Response(
            JSON.stringify(finalResult),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
    } catch (error) {
        console.error("Edge Function Error:", error);
        return new Response(JSON.stringify({
            error: error.message,
            stack: error.stack,
            details: "Check Edge Function logs"
        }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
    }
})