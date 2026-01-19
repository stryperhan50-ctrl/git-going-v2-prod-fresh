import React, { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { Observer } from '../lib/observer';
import { useNavigate, useLocation } from 'react-router-dom';
import { Lock, Mail, ArrowRight, Loader2, AlertCircle, Rocket } from 'lucide-react';

/**
 * [APOLLON L1 Protocol: AuthOrchestrator]
 * Manages the authentication lifecycle with structural integrity and self-verification.
 */
class AuthOrchestrator {
    static async validateSession() {
        if (!supabase) return { success: false, error: 'SUPABASE_NOT_CONFIGURED' };
        const { data: { session }, error } = await supabase.auth.getSession();
        return { success: !error && !!session, session, error };
    }

    static async executeOAuth(provider: 'github' | 'google', origin: string) {
        if (!supabase) throw new Error('System Layer L0: Access Denied (Supabase Missing)');

        const options: any = {
            redirectTo: origin,
            scopes: provider === 'github' ? 'repo' : undefined
        };

        return await supabase.auth.signInWithOAuth({
            provider,
            options
        });
    }

    static analyzeError(err: any) {
        const analysis = {
            status: "FAILED",
            code: err.code || "Unknown logic collapse",
            message: err.message || "Anomalous integrity error occurred",
            severity: "Critical",
            recommendation: "Please verify login settings and Supabase Redirect URL."
        };

        if (analysis.message.includes("origin")) {
            analysis.recommendation = "Add current domain to Supabase Dashboard > Auth > Redirect URLs.";
        }

        if (analysis.message.includes("invalid") || analysis.message.includes("expired")) {
            analysis.recommendation = "Authentication link has expired or reached security limits. Please try logging in again.";
        }

        if (analysis.code === "500" || analysis.message.includes("500")) {
            analysis.recommendation = "Supabase Auth Server error. Please verify the GitHub OAuth Callback URL in Developer Settings.";
        }

        if (window.location.protocol === 'https:' && window.location.hostname === 'localhost') {
            analysis.recommendation = "Local HTTPS detected. Please use http://localhost:5173 to avoid secure connection errors.";
        }

        return analysis;
    }
}

const LoginPage = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<any>(null);
    const navigate = useNavigate();
    const location = useLocation();
    const [authStatus, setAuthStatus] = useState<string | null>(null);
    const [isRedirectMode, setIsRedirectMode] = useState(false);
    const [hasSession, setHasSession] = useState(false);
    const [redirectUrl, setRedirectUrl] = useState<string | null>(null);

    const isHttpsMismatch = React.useMemo(() =>
        window.location.protocol === 'https:' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'),
        []);

    const handleCopyTokens = useCallback(async () => {
        const { success, session } = await AuthOrchestrator.validateSession();
        if (success && session) {
            const tokenData = JSON.stringify({
                accessToken: session.access_token,
                refreshToken: session.refresh_token
            });
            await navigator.clipboard.writeText(tokenData);
            setAuthStatus('Integrity token copied. Paste it into VS Code.');
            setTimeout(() => setAuthStatus(null), 3000);
        }
    }, []);

    // [APOLLON L2] Redirect Logic Synchronization
    React.useEffect(() => {
        if (!supabase) {
            Observer.traceState('LoginPage', 'Supabase Client Missing', null);
            return;
        }

        const params = new URLSearchParams(window.location.search);
        let shouldRedirect = params.get('redirectToVsCode') === 'true';
        let vscodeScheme = params.get('vscodeScheme');
        let extensionId = params.get('extensionId');
        let goto = params.get('goto');

        // [PROTOCOL: LockProtocol] Pin goto if present
        if (goto) {
            console.log('[Integrity] Locking goto destination:', goto);
            sessionStorage.setItem('gg_integrity_goto', goto);
        }

        if (shouldRedirect) {
            sessionStorage.setItem('gg_shouldRedirect', 'true');
            if (vscodeScheme) sessionStorage.setItem('gg_vscodeScheme', vscodeScheme);
            if (extensionId) sessionStorage.setItem('gg_extensionId', extensionId);
        } else if (sessionStorage.getItem('gg_shouldRedirect') === 'true') {
            shouldRedirect = true;
            vscodeScheme = vscodeScheme || sessionStorage.getItem('gg_vscodeScheme');
            extensionId = extensionId || sessionStorage.getItem('gg_extensionId');
        }

        setIsRedirectMode(shouldRedirect);
        const activeScheme = vscodeScheme || 'vscode';
        const activeExtensionId = extensionId || 'SoulNest.git-going-architect';

        const doRedirect = async (providedSession: any) => {
            // [HUB-V18] Freshness Protocol: Re-fetch session to get the most recent tokens
            // This prevents using a rotated/invalid refresh token if background refresh occurred.
            if (!supabase) return;
            const { data: { session: freshSession } } = await supabase.auth.getSession();
            const session = freshSession || providedSession;
            if (!session) return;
            setHasSession(true);

            // [FIX] Re-check sessionStorage for redirect flag (OAuth may have cleared URL params)
            const storedRedirect = sessionStorage.getItem('gg_shouldRedirect') === 'true';
            const finalShouldRedirect = shouldRedirect || storedRedirect;

            if (finalShouldRedirect) {
                const storedScheme = sessionStorage.getItem('gg_vscodeScheme') || activeScheme;
                const storedExtId = sessionStorage.getItem('gg_extensionId') || activeExtensionId;

                const protocol = `${storedScheme}://${storedExtId}/auth`;
                const tokens = `access_token=${encodeURIComponent(session.access_token)}&refresh_token=${encodeURIComponent(session.refresh_token)}`;
                const targetUrl = `${protocol}?${tokens}`;
                setRedirectUrl(targetUrl);

                setAuthStatus('VS Code로 동기화 중...');
                console.log('[VS Code Redirect] Attempting redirect to:', targetUrl);

                // [FIX] Multi-attempt redirect for reliability
                const attemptRedirect = (attempt: number) => {
                    if (attempt > 3) {
                        setAuthStatus('VS Code 리다이렉트 실패. 아래 버튼을 클릭하세요.');
                        return;
                    }
                    console.log(`[VS Code Redirect] Attempt ${attempt}...`);
                    window.location.href = targetUrl;

                    // If still on page after 1 second, retry
                    setTimeout(() => {
                        if (document.hasFocus()) {
                            attemptRedirect(attempt + 1);
                        }
                    }, 1000);
                };

                setTimeout(() => attemptRedirect(1), 200);
            }
        };

        AuthOrchestrator.validateSession().then(({ success, session }) => {
            Observer.traceState('LoginPage', 'Initial Session Check', { hasSession: !!session });
            if (success && session) {
                doRedirect(session);
                // [Extension Sync] Broadcast for seamless login
                import('../lib/authSync').then(({ broadcastAuthToExtension }) => {
                    broadcastAuthToExtension(session);
                });

                if (!shouldRedirect) {
                    const lockedGoto = sessionStorage.getItem('gg_integrity_goto');
                    const from = (location as any).state?.from?.pathname || params.get('goto') || lockedGoto || '/repositories';
                    if (lockedGoto) sessionStorage.removeItem('gg_integrity_goto');
                    navigate(from);
                }
            }
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            Observer.traceState('LoginPage', `Auth State Change: ${event}`, { hasSession: !!session });
            if (session) setHasSession(true);
            if (event === 'SIGNED_IN' && session) {
                doRedirect(session);
                // [Extension Sync] Broadcast for seamless login
                import('../lib/authSync').then(({ broadcastAuthToExtension }) => {
                    broadcastAuthToExtension(session);
                });

                if (!shouldRedirect) {
                    const lockedGoto = sessionStorage.getItem('gg_integrity_goto');
                    const from = (location as any).state?.from?.pathname || params.get('goto') || lockedGoto || '/repositories';
                    if (lockedGoto) sessionStorage.removeItem('gg_integrity_goto');
                    navigate(from);
                }
            }
            if (event === 'SIGNED_OUT') {
                setHasSession(false);
                sessionStorage.clear();
            }
        });

        // Debug Log: Current Environment
        Observer.auditSupabase(supabase);

        return () => subscription.unsubscribe();
    }, [navigate]);

    const isExtension = window.location.protocol === 'chrome-extension:';

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            if (!supabase) throw new Error("Supabase initialization failed (check configuration)");

            if (isExtension && email === 'demo@gitgoing.com' && password === 'demo') {
                localStorage.setItem('gitgoing_demo_mode', 'true');
                navigate('/architect');
                return;
            }

            const { error } = await supabase.auth.signInWithPassword({ email, password });
            if (error) throw error;

            localStorage.removeItem('gitgoing_demo_mode');
            const params = new URLSearchParams(window.location.search);
            const lockedGoto = sessionStorage.getItem('gg_integrity_goto');
            const from = (location as any).state?.from?.pathname || params.get('goto') || lockedGoto || '/repositories';
            if (lockedGoto) sessionStorage.removeItem('gg_integrity_goto');
            navigate(from);
        } catch (err: any) {
            if (email === 'demo@gitgoing.com' && password === 'demo') {
                localStorage.setItem('gitgoing_demo_mode', 'true');
                const params = new URLSearchParams(window.location.search);
                const from = (location as any).state?.from?.pathname || params.get('goto') || '/repositories';
                navigate(from);
                return;
            }
            setError(AuthOrchestrator.analyzeError(err));
        } finally {
            setLoading(false);
        }
    };

    const handleGitHubLogin = async () => {
        if (isExtension) {
            // [UX] Seamlessly open Web Login. content.js will sync the session back.
            window.open('https://gitgoing.netlify.app/login', '_blank');
            return;
        }

        if (!supabase) {
            setError(AuthOrchestrator.analyzeError(new Error("Supabase not connected")));
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const redirectUrl = window.location.origin;

            console.log('[Auth] GitHub OAuth Start. Target:', redirectUrl);
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'github',
                options: {
                    redirectTo: redirectUrl,
                    scopes: 'repo',
                },
            });
            if (error) throw error;
        } catch (err: any) {
            setError(AuthOrchestrator.analyzeError(err));
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        if (isExtension) {
            // [UX] Seamlessly open Web Login. content.js will sync the session back.
            window.open('https://gitgoing.netlify.app/login', '_blank');
            return;
        }

        if (!supabase) {
            setError(AuthOrchestrator.analyzeError(new Error("Supabase not connected")));
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const redirectUrl = window.location.origin;

            console.log('[Auth] Google OAuth Start. Target:', redirectUrl);
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: redirectUrl,
                },
            });
            if (error) throw error;
        } catch (err: any) {
            setError(AuthOrchestrator.analyzeError(err));
        } finally {
            setLoading(false);
        }
    };

    const handleSignUp = async () => {
        setLoading(true);
        setError(null);
        if (!supabase) {
            setError({ message: 'Supabase is not configured.' });
            setLoading(false);
            return;
        }
        try {
            const { error } = await supabase.auth.signUp({
                email,
                password,
            });
            if (error) throw error;
            alert('Confirmation email sent!');
        } catch (err: any) {
            setError(AuthOrchestrator.analyzeError(err));
        } finally {
            setLoading(false);
        }
    };


    return (
        <div className="min-h-screen bg-[#0f172a] flex flex-col items-center justify-center p-4 notranslate" translate="no">

            <div className="max-w-md w-full bg-slate-800/50 backdrop-blur-md rounded-2xl border border-slate-700 p-8 shadow-2xl relative overflow-hidden">
                {/* Unified Success & Redirect UI */}
                {(hasSession && isRedirectMode) ? (
                    <div className="mb-8 p-6 bg-blue-600/10 border-2 border-blue-500/30 rounded-2xl shadow-xl animate-in fade-in zoom-in duration-500">
                        <div className="flex items-center justify-center gap-3 mb-4">
                            <div className="w-3 h-3 bg-blue-500 rounded-full animate-ping" />
                            <span className="text-blue-100 font-bold text-xl">Sign In Successful!</span>
                        </div>
                        <p className="text-sm text-blue-300 mb-6 text-center leading-relaxed">
                            {authStatus || 'Automatically syncing with VS Code...'} <br />
                            <span className="text-xs opacity-70">Please check the permission popup in your browser.</span>
                        </p>

                        <div className="space-y-3">
                            <button
                                onClick={() => {
                                    if (redirectUrl) window.location.href = redirectUrl;
                                }}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-black shadow-lg shadow-blue-500/30 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                            >
                                <Rocket className="w-4 h-4" /> Open VS Code (Auto Redirect)
                            </button>
                            <button
                                onClick={handleCopyTokens}
                                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold border border-slate-700 transition-all flex items-center justify-center gap-2"
                            >
                                <Lock className="w-3 h-3" /> Manual Handshake (Copy Token)
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {isHttpsMismatch ? (
                            <div className="bg-yellow-900/30 border border-yellow-500/30 rounded-lg p-4 mb-6 text-left animate-bounce">
                                <div className="flex items-start gap-3">
                                    <AlertCircle className="w-5 h-5 text-yellow-400 mt-0.5 flex-shrink-0" />
                                    <div className="text-sm text-yellow-200">
                                        <p className="font-bold mb-1"><span>⚠️ Secure Connection Detected</span></p>
                                        <p className="text-xs"><span>HTTPS detected on localhost. This may cause 'Secure Connection' errors.</span></p>
                                        <p className="mt-2 text-xs font-bold text-blue-300 underline">
                                            <a href={`http://${window.location.host}${window.location.pathname}`}><span>Click here to switch to HTTP &rarr;</span></a>
                                        </p>
                                    </div>
                                </div>
                            </div>
                        ) : null}

                        {isExtension ? (
                            <div className="bg-blue-900/30 border border-blue-500/30 rounded-lg p-4 mb-6 text-left">
                                <div className="flex items-start gap-3">
                                    <AlertCircle className="w-5 h-5 text-blue-400 mt-0.5 flex-shrink-0" />
                                    <div className="text-sm text-blue-200 break-all">
                                        <p className="font-bold mb-2 text-blue-100"><span>🔒 Extension Login Configuration</span></p>
                                        <p className="mb-2"><span>To use real login, add the following URL to </span><strong>Supabase Dashboard</strong><span>:</span></p>
                                        <code className="block bg-black/30 p-2 rounded text-xs font-mono text-yellow-300 mb-2 select-all">
                                            <span>{window.location.origin}</span>
                                        </code>
                                        <p className="text-xs text-slate-400"><span>Settings &gt; Auth &gt; URL Configuration &gt; Redirect URLs</span></p>
                                        <p className="mt-2 text-xs text-green-300"><span>💡 Or use [Demo Account] for instant access!</span></p>
                                    </div>
                                </div>
                            </div>
                        ) : null}

                        <div className="grid grid-cols-2 gap-4 mb-6">
                            <button
                                onClick={handleGitHubLogin}
                                className="flex items-center justify-center gap-2 bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-lg transition border border-slate-600 font-medium"
                            >
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" /></svg>
                                <span>GitHub</span>
                            </button>
                            <button
                                onClick={handleGoogleLogin}
                                className="flex items-center justify-center gap-2 bg-white hover:bg-gray-100 text-slate-900 py-3 rounded-lg transition border border-gray-200 font-medium"
                            >
                                <svg className="w-5 h-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" /><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" /><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.84.81-.81z" fill="#FBBC05" /><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" /></svg>
                                <span>Google</span>
                            </button>
                        </div>

                        <div className="relative mb-6">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-slate-700"></div>
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-2 bg-slate-800 text-slate-500">OR CONTINUE WITH EMAIL</span>
                            </div>
                        </div>

                        <form onSubmit={handleLogin} className="space-y-6">
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2"><span>Email</span></label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg py-3 pl-10 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all placeholder-slate-600"
                                        placeholder="name@company.com"
                                        required
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2"><span>Password</span></label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg py-3 pl-10 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all placeholder-slate-600"
                                        placeholder="••••••••"
                                        required
                                    />
                                </div>
                            </div>

                            {error ? (
                                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 space-y-2 animate-in slide-in-from-top-2">
                                    <div className="flex items-start gap-3">
                                        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                                        <div className="space-y-1">
                                            <p className="text-sm font-bold text-red-400"><span>{error.message || 'Login Error'}</span></p>
                                            <p className="text-xs text-red-500/70 font-mono"><span>Code: {error.code}</span></p>
                                        </div>
                                    </div>
                                    {error.recommendation ? (
                                        <div className="bg-red-950/30 p-2 rounded border border-red-500/20">
                                            <p className="text-[11px] text-yellow-200/80 leading-tight">
                                                <span>💡 {error.recommendation}</span>
                                            </p>
                                        </div>
                                    ) : null}
                                </div>
                            ) : null}

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg transition-all flex items-center justify-center gap-2 hover:shadow-lg hover:shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><span>Sign In</span> <ArrowRight className="w-4 h-4" /></>}
                            </button>

                            <div className="flex items-center justify-between mt-4">
                                <button type="button" onClick={handleSignUp} className="text-sm text-slate-400 hover:text-white transition">
                                    <span>Sign Up</span>
                                </button>
                                <button type="button" onClick={() => navigate('/')} className="text-sm text-slate-500 hover:text-slate-300 transition">
                                    <span>To Main</span>
                                </button>
                            </div>
                        </form>

                        {/* Emergency Manual Sync Fallback */}
                        {hasSession && !isRedirectMode ? (
                            <div className="mt-8 pt-6 border-t border-slate-700/50">
                                <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4">
                                    <p className="text-xs text-yellow-200 mb-3 text-center">
                                        <span>💡 Need VS Code sync? Auto-sync not detected.</span>
                                    </p>
                                    <button
                                        onClick={handleCopyTokens}
                                        className="w-full py-2.5 bg-yellow-600 hover:bg-yellow-500 text-white rounded-lg text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-2"
                                    >
                                        <Lock className="w-4 h-4" />
                                        <span>Manually Copy Token for VS Code</span>
                                    </button>
                                </div>
                            </div>
                        ) : null}

                        <div className="mt-8 pt-6 border-t border-slate-700/50 text-center">
                            <p className="text-xl font-bold text-green-500 animate-bounce">
                                <span>Version 6.5 (Architect Mode Active)</span>
                            </p>
                            <p className="text-xs text-slate-500 mt-2">
                                <span>Demo Account: demo@gitgoing.com / demo</span>
                            </p>
                            <div className="mt-4 p-3 bg-slate-900/80 rounded border border-slate-700 text-left text-[10px] text-slate-400 font-mono break-all space-y-1">
                                <p className="font-bold text-slate-300 mb-1">Diagnostic Info (v9.7 High-Res):</p>
                                <p>Connection: {window.location.origin}</p>
                                <p>Hash State: {window.location.hash ? "Detected (May contain Access Token)" : "None"}</p>
                                <p>Active URL: {(supabase as any)?.supabaseUrl}</p>
                                <p>Session-Storage: {sessionStorage.getItem('gg_shouldRedirect') === 'true' ? "VS-CODE Mode" : "Standard Mode"}</p>
                                <div className="mt-2 text-[9px] text-yellow-400 opacity-60">
                                    * If login fails, please check [Auth] logs in browser console (F12).
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default LoginPage;
