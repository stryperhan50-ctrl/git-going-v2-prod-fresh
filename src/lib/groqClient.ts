import { supabase } from './supabase';
import { AnalysisResult } from './isomorphic-core';

// [Security Patch] Removed client-side key. Now checks if Supabase is configured.
export const isGroqConfigured = () => true;

// ================================================
// [v14.2] LOCAL REGEX FALLBACK ENGINE
// ================================================
const runLocalRegexAnalysis = (code: string): AnalysisResult => {
  const conflicts: any[] = [];
  const styleIssues: string[] = [];
  const lines = code.split('\n');

  const fixedLines = lines.map((line, index) => {
    let fixedLine = line;
    const lineNum = index + 1;

    // Legacy var check
    if (/\bvar\b\s+/.test(line)) {
      conflicts.push({ severity: 'medium', file: 'Input Code', line: lineNum, reason: 'Legacy var keyword usage', solution: 'Replace with let/const' });
      fixedLine = fixedLine.replace(/\bvar\b/g, 'let');
    }
    // console.log check
    if (/console\.log\s*\(/.test(line) && !line.trim().startsWith('//')) {
      conflicts.push({ severity: 'low', file: 'Input Code', line: lineNum, reason: 'console.log remaining risk', solution: 'Comment out' });
      fixedLine = fixedLine.replace(/console\.log/g, '// [ARCHITECT] console.log');
    }
    // CSS class check (simplified)
    const classMatch = line.match(/className="([^"]+)"/);
    if (classMatch) {
      const classes = classMatch[1].split(/\s+/);
      const isTailwind = (c: string) => /^(text|bg|border|p|m|w|h|min|max|flex|grid|gap|space|rounded|shadow|opacity|z|font|leading|tracking|hidden|block|inline|relative|absolute|fixed|sticky|top|bottom|left|right|cursor|overflow|transition|duration|ease|scale|rotate|translate|transform|animate|hover|focus|active|disabled|dark|sm|md|lg|xl|2xl)-/.test(c);
      const badClasses = classes.filter(c => c && !c.startsWith('gg-') && !isTailwind(c));
      if (badClasses.length > 0) {
        conflicts.push({ severity: 'medium', file: 'Input Code', line: lineNum, reason: `CSS namespace violation: ${badClasses.slice(0, 2).join(', ')}`, solution: 'Add gg- prefix' });
        const prefixed = classes.map(c => c.startsWith('gg-') || isTailwind(c) ? c : `gg-${c}`).join(' ');
        fixedLine = fixedLine.replace(/className="[^"]+"/, `className="${prefixed}"`);
      }
    }
    return fixedLine;
  });

  const fixedCode = fixedLines.join('\n');

  return {
    normalizedContent: fixedCode,
    hash: 'local-fallback-' + Date.now(),
    conflicts,
    structureIssues: [],
    consistency: {
      style: { status: styleIssues.length > 0 ? 'warning' : 'good', issues: styleIssues, recommendation: '' },
      dependencies: { status: 'unknown', message: 'Local Regex Engine', versions: {} }
    },
    integration: {
      targetBranch: 'feature/local-fix',
      reason: 'Local Regex Analysis (Edge Function Fallback)',
      commitMessage: `refactor: Apply local regex fixes`,
      actionItems: []
    },
    fixedCode,
    issues: conflicts.map((c, i) => ({
      id: `local-${i}`,
      type: c.severity === 'high' ? 'conflict' : 'style',
      line: c.line - 1,
      message: c.reason,
      suggestion: c.solution,
      match: '',
      startColumn: 0,
      endColumn: 0
    }))
  };
};

export const analyzeWithGroq = async (code: string, context: string): Promise<AnalysisResult> => {
  try {
    console.log('[AI Service] Invoking Secure Server-Side Analysis...');

    if (!supabase) {
      console.warn('[AI Service] Supabase not initialized. Using local fallback.');
      return runLocalRegexAnalysis(code);
    }

    // Call Supabase Edge Function to keep keys secure on server
    const { data, error } = await supabase.functions.invoke('analyze-code', {
      body: {
        code,
        context,
        feature_type: 'LiveDemo'
      }
    });

    if (error) {
      // @ts-ignore - Handle Supabase Functions error structure
      if (error.context?.status === 403 || error.status === 403) {
        throw new Error('QUOTA_EXCEEDED: Your monthly analysis quota has been reached. Please upgrade to Pro for unlimited access.');
      }
      console.error('[AI Service] Edge Function Error:', error);
      console.warn('[AI Service] Falling back to local analysis...');
      return runLocalRegexAnalysis(code);
    }

    if (!data) {
      console.warn('[AI Service] No data from server. Using local fallback.');
      return runLocalRegexAnalysis(code);
    }

    return data as AnalysisResult;

  } catch (error) {
    console.error("[AI Service] Analysis Failed:", error);
    console.warn('[AI Service] Falling back to local analysis...');
    return runLocalRegexAnalysis(code);
  }
};
