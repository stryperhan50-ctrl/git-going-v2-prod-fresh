import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Github, ArrowRight, Shield } from 'lucide-react';

const ConnectGithubPage = () => {
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleConnectGithub = async () => {
        if (!supabase) return;
        try {
            setLoading(true);
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'github',
                options: {
                    redirectTo: window.location.origin + '/dashboard',
                    scopes: 'repo read:user user:email'
                }
            });
            if (error) throw error;
        } catch (err) {
            console.error('GitHub connection failed:', err);
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#020617] flex items-center justify-center p-6 relative overflow-hidden">
            {/* Background Effects */}
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 rounded-full blur-[120px] animate-pulse" />
            <div className="absolute bottom-[20%] right-[-5%] w-[35%] h-[35%] bg-purple-600/10 rounded-full blur-[100px]" />

            <div className="max-w-md w-full relative z-10">
                <div className="text-center mb-10">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl mb-6 group">
                        <Github className="w-8 h-8 text-white group-hover:scale-110 transition-transform" />
                    </div>
                    <h1 className="text-3xl font-black text-white mb-3 tracking-tight">Connect GitHub</h1>
                    <p className="text-slate-400 text-lg leading-relaxed">
                        Git Going requires access to your repositories to perform architectural analysis.
                    </p>
                </div>

                <div className="bg-slate-900/50 backdrop-blur-xl border border-white/10 p-8 rounded-[2rem] shadow-2xl">
                    <div className="space-y-6">
                        <div className="flex items-start gap-4 p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
                            <Shield className="w-6 h-6 text-blue-400 flex-shrink-0 mt-0.5" />
                            <div>
                                <h3 className="text-sm font-bold text-blue-300 mb-1">Why is this required?</h3>
                                <p className="text-xs text-slate-400 leading-relaxed">
                                    We need strictly scoped access to read your code and suggest fixes. We never modify code without your explicit approval.
                                </p>
                            </div>
                        </div>

                        <button
                            onClick={handleConnectGithub}
                            disabled={loading}
                            className="w-full py-4 bg-white hover:bg-slate-50 text-slate-950 font-bold rounded-xl transition-all flex items-center justify-center gap-3 shadow-lg shadow-white/5 active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed group"
                        >
                            {loading ? (
                                <div className="w-5 h-5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                            ) : (
                                <>
                                    <Github className="w-5 h-5" />
                                    <span>Link GitHub Account</span>
                                    <ArrowRight className="w-4 h-4 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                </>
                            )}
                        </button>

                        <div className="text-center">
                            <p className="text-xs text-slate-500 mb-2">Don't have a GitHub account?</p>
                            <a
                                href="https://github.com/signup"
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm font-bold text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1"
                            >
                                <span>Create one now</span>
                                <ExternalLinkIcon className="w-3 h-3" />
                            </a>
                        </div>
                    </div>
                </div>

                <div className="mt-8 text-center">
                    <button onClick={() => navigate('/')} className="text-sm text-slate-600 hover:text-slate-400 transition-colors">
                        Back to Home
                    </button>
                </div>
            </div>
        </div>
    );
};

const ExternalLinkIcon = ({ className }: { className?: string }) => (
    <svg
        className={className}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
    >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
    </svg>
);

export default ConnectGithubPage;
