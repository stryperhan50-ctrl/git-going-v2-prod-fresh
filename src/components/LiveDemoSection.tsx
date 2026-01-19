import { useState } from 'react';
import { analyzeWithGroq } from '../lib/groqClient';
import { SyncIssue } from '../lib/schema';
import { Sparkles, Play, Code2, AlertTriangle, CheckCircle, ArrowRight, Loader2 } from 'lucide-react';

const DEFAULT_CODE = `// Sample React Component with issues
import React from 'react';
var oldVar = "legacy"; // Issue: var usage

function UserCard({ name }) {
    console.log("Rendering card..."); // Issue: console.log
    
    // Issue: standard CSS class without gg- prefix
    return (
        <div className="card shadow-md p-4 bg-white">
            <h2 className="text-xl font-bold">{name}</h2>
            <button className="btn-primary mt-2">
                Click Me
            </button>
        </div>
    );
}`;

export default function LiveDemoSection() {
    const [code, setCode] = useState(DEFAULT_CODE);
    const [fixedCode, setFixedCode] = useState('');
    const [issues, setIssues] = useState<SyncIssue[]>([]);
    const [analyzed, setAnalyzed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleAnalyze = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await analyzeWithGroq(code, 'LiveDemo');
            setFixedCode(result.fixedCode);

            // Map AnalysisResult conflicts and issues to SyncIssue
            const mappedIssues: SyncIssue[] = [
                ...(result.conflicts || []).map((c: any) => ({
                    id: Math.random().toString(),
                    type: 'logic' as const,
                    line: (c.line || 1) - 1,
                    message: c.reason,
                    suggestion: c.solution,
                    match: '',
                    startColumn: 0,
                    endColumn: 0
                })),
                ...(result.issues || []).map((i: any) => ({
                    id: i.id || Math.random().toString(),
                    type: i.type || 'style',
                    line: i.line || 0,
                    message: i.message,
                    suggestion: i.suggestion,
                    match: i.match || '',
                    startColumn: i.startColumn || 0,
                    endColumn: i.endColumn || 0
                }))
            ];

            setIssues(mappedIssues);
            setAnalyzed(true);
        } catch (err: any) {
            console.error('Analysis failed:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <section className="py-24 bg-slate-900 border-t border-slate-800 relative overflow-hidden notranslate" translate="no" id="live-demo">
            {/* Background Decorations */}
            <div className="absolute top-0 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -translate-y-1/2"></div>
            <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl translate-y-1/2"></div>

            <div className="max-w-7xl mx-auto px-6 relative z-10">
                <div className="text-center mb-16">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-sm font-medium mb-6">
                        <Sparkles className="w-4 h-4" />
                        <span>Interactive Demo</span>
                    </div>
                    <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">
                        <span>Experience</span> <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">Apollo Logic</span> <span>Now</span>
                    </h2>
                    <p className="text-lg text-slate-400 max-w-2xl mx-auto">
                        <span>Paste your code or use the sample below. See how Apollo accurately detects issues and auto-fixes them based on your rules, instantly in your browser.</span>
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Left: Input Editor */}
                    <div className="flex flex-col h-[500px] bg-slate-950 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden group hover:border-indigo-500/30 transition-colors">
                        <div className="flex items-center justify-between px-4 py-3 bg-slate-900/50 border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <Code2 className="w-4 h-4 text-indigo-400" />
                                <span className="text-sm font-medium text-slate-300">Input Code.tsx</span>
                            </div>
                            <div className="flex gap-1.5">
                                <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                                <div className="w-3 h-3 rounded-full bg-slate-700"></div>
                            </div>
                        </div>
                        <div className="flex-1 relative">
                            <textarea
                                value={code}
                                onChange={(e) => {
                                    setCode(e.target.value);
                                    setAnalyzed(false);
                                }}
                                className="w-full h-full bg-transparent text-slate-300 font-mono text-sm p-4 resize-none focus:outline-none focus:ring-0 leading-relaxed"
                                spellCheck="false"
                            />
                        </div>
                        <div className="p-4 bg-slate-900/50 border-t border-slate-800">
                            <button
                                onClick={handleAnalyze}
                                disabled={loading}
                                className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-medium rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg hover:shadow-indigo-500/25 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Analyzing with Cloud Engine...</span>
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-4 h-4 fill-current" />
                                        <span>Analyze & Fix Issues</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* Right: Output / Results */}
                    <div className="flex flex-col h-[500px] bg-slate-950 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden relative notranslate" translate="no">
                        {error ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-red-950/90 backdrop-blur-md z-30">
                                <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center mb-4 border border-red-500/20">
                                    <AlertTriangle className="w-8 h-8 text-red-500" />
                                </div>
                                <h3 className="text-xl font-semibold text-white mb-2 font-outfit"><span>Analysis Failed</span></h3>
                                <p className="text-red-200/70 text-sm max-w-xs mb-8 leading-relaxed">
                                    <span>
                                        {error.includes('QUOTA_EXCEEDED')
                                            ? 'Your monthly free analysis quota has been reached. Please upgrade to Pro for unlimited use or wait until next month.'
                                            : error}
                                    </span>
                                </p>
                                <div className="flex gap-3">
                                    <button
                                        onClick={() => setError(null)}
                                        className="px-6 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-sm font-medium transition-all"
                                    >
                                        <span>Dismiss</span>
                                    </button>
                                    {error.includes('QUOTA_EXCEEDED') ? (
                                        <a
                                            href="#pricing"
                                            onClick={() => setError(null)}
                                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-medium transition-all shadow-lg shadow-indigo-600/20"
                                        >
                                            <span>View Plans</span>
                                        </a>
                                    ) : null}
                                </div>
                            </div>
                        ) : null}

                        {loading ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-950/80 backdrop-blur-sm z-20">
                                <Loader2 className="w-12 h-12 text-indigo-500 animate-spin mb-4" />
                                <h3 className="text-xl font-semibold text-white mb-1 font-outfit"><span>Running Apollo Engine</span></h3>
                                <p className="text-slate-500 text-sm"><span>Validating architecture rules...</span></p>
                            </div>
                        ) : null}

                        {!analyzed && !loading ? (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-950/80 backdrop-blur-sm z-20">
                                <div className="w-16 h-16 rounded-2xl bg-slate-900 flex items-center justify-center mb-4 border border-slate-800">
                                    <ArrowRight className="w-8 h-8 text-slate-600" />
                                </div>
                                <h3 className="text-xl font-semibold text-white mb-2 font-outfit"><span>Ready to Analyze</span></h3>
                                <p className="text-slate-500 max-w-xs text-sm">
                                    <span>Run the analysis to see Apollo Logic in action. It will detect legacy code, console logs, and CSS issues.</span>
                                </p>
                            </div>
                        ) : null}

                        <div className="flex items-center justify-between px-4 py-3 bg-slate-900/50 border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <CheckCircle className="w-4 h-4 text-emerald-400" />
                                <span className="text-sm font-medium text-slate-300">Fixed Output</span>
                            </div>
                            {analyzed ? (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                    <span>{issues.length} Issues Fixed</span>
                                </span>
                            ) : null}
                        </div>

                        <div className="flex-1 overflow-auto bg-slate-950/50">
                            <pre className="p-4 text-sm font-mono leading-relaxed text-emerald-100/90 whitespace-pre-wrap">
                                <span>{fixedCode || code}</span>
                            </pre>
                        </div>

                        {/* Analysis Report */}
                        {analyzed && issues.length > 0 ? (
                            <div className="h-40 overflow-y-auto bg-slate-900 border-t border-slate-800 p-4">
                                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3"><span>Detection Log</span></h4>
                                <div className="space-y-2">
                                    {issues.map((issue, idx) => (
                                        <div key={idx} className="flex items-start gap-3 p-2 rounded-lg bg-slate-800/50 border border-slate-700/50">
                                            <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                                            <div className="min-w-0">
                                                <p className="text-sm text-slate-200 font-medium truncate"><span>{issue.message}</span></p>
                                                <p className="text-xs text-slate-500 mt-0.5"><span>Line {issue.line + 1}: {issue.suggestion}</span></p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </section>
    );
}
