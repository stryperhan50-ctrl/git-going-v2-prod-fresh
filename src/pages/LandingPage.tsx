import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Cpu, Zap, PlayCircle, GitMerge,
    Rocket, ArrowRight, Check,
    CheckCircle2, Shield, Sparkles, X
} from 'lucide-react';
import ReviewSection from '../components/ReviewSection';
import LiveDemoSection from '../components/LiveDemoSection';
import { supabase } from '../lib/supabase';
import { Observer } from '../lib/observer';

const TypingTerminal = () => {
    return (
        <div className="font-mono text-[10px] md:text-xs leading-relaxed notranslate" translate="no">
            <div className="text-slate-400 mb-1 flex items-center gap-2">
                <span>$ git commit -m "update user schema"</span>
            </div>
            <div className="text-blue-400 mb-1">
                {">> 🤖 Analyzing Git Going..."}
            </div>
            <div className="text-yellow-400 font-bold mb-1">
                {">> ⚠️ Warning Detected (Logic Conflict)"}
            </div>
            <div className="text-slate-500 italic mb-1">
                {"// user_id type mismatch: DB(UUID) vs Code(String)"}
            </div>
            <div className="text-green-400 font-bold mb-1">
                {">> ✅ Auto-fixed by Vitality Protocol"}
            </div>
            <div className="text-green-300 animate-pulse font-bold flex items-center gap-2">
                {">> Commit Successful! 🚀"}
                <span className="inline-block w-2 h-4 bg-blue-500 animate-pulse" />
            </div>
        </div>
    );
};

const LandingPage = () => {
    const navigate = useNavigate();
    const [scrolled, setScrolled] = useState(false);
    const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 20);
        window.addEventListener('scroll', handleScroll);

        // [PROTOCOL: Mandatory Integrity v7.0]
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const isVsCodeRedirect = params.get('redirectToVsCode') === 'true';

            // 1. LockProtocol: Pin destination to sessionStorage
            const gotoPath = params.get('goto');
            if (gotoPath) {
                console.log('[Integrity] Locking goto path:', gotoPath);
                sessionStorage.setItem('gg_integrity_goto', gotoPath);
            }

            const checkSession = async () => {
                // Prioritize VS Code redirect flow
                if (isVsCodeRedirect) {
                    Observer.traceState('LandingPage', 'Redirecting: VS Code Mode', { url: window.location.search });
                    navigate(`/login${window.location.search}${window.location.hash}`);
                    return;
                }

                // 2. IntegrityFallback: Retrieve locked path
                const lockedGoto = sessionStorage.getItem('gg_integrity_goto');
                const targetPath = gotoPath || lockedGoto;

                // [FIX] Check for pending VS Code Handshake (persisted across OAuth)
                const pendingVsCodeAuth = sessionStorage.getItem('gg_shouldRedirect') === 'true';

                if (!supabase) return;

                // [Anti-Gravity Recovery] Force Refresh & Loop Prevention
                const { data: { session }, error } = await supabase.auth.getSession();

                if (error || !session) {
                    // Clean state if session invalid
                    if (isVsCodeRedirect) {
                        navigate(`/login${window.location.search}${window.location.hash}`);
                    }
                    return;
                }

                // [Anti-Gravity Recovery] Double-check User Object Integrity
                if (!session.user) {
                    await supabase.auth.signOut();
                    return;
                }

                if (isVsCodeRedirect || pendingVsCodeAuth) {
                    console.log('[Integrity] Extension Auth Detected -> Forcing Redirect to Login Bridge');
                    // FORCE navigation to login page to handle the handshake, overriding any dashboard redirect
                    navigate(`/login${window.location.search}${window.location.hash}`);
                    return;
                }

                if (targetPath) {
                    console.log('[Integrity] Redirecting to locked destination:', targetPath);
                    sessionStorage.removeItem('gg_integrity_goto');
                    navigate(targetPath + window.location.search);
                } else {
                    // Only redirect to dashboard if explicitly NOT an extension auth flow
                    console.log('[Auth] Valid session found, redirecting to Dashboard');
                    navigate('/dashboard');
                }
            };

            const { data: { subscription } } = supabase?.auth.onAuthStateChange((event, session) => {
                const pendingVsCodeAuth = sessionStorage.getItem('gg_shouldRedirect') === 'true';

                if (event === 'SIGNED_IN' && session) {
                    if (isVsCodeRedirect || pendingVsCodeAuth) {
                        console.log('[Integrity] Auth State Change -> Resuming VS Code Handshake...');
                        navigate(`/login${window.location.search}${window.location.hash}`);
                    } else {
                        navigate('/dashboard');
                    }
                }
            }) || { data: { subscription: { unsubscribe: () => { } } } };

            checkSession();
            return () => {
                window.removeEventListener('scroll', handleScroll);
                subscription.unsubscribe();
            };
        }

        return () => window.removeEventListener('scroll', handleScroll);
    }, [navigate]);

    return (
        <div className="min-h-screen bg-[#020617] text-slate-200 selection:bg-blue-500/30 notranslate" translate="no">
            {/* Animated Background Mesh */}
            <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 rounded-full blur-[120px] animate-pulse" />
                <div className="absolute bottom-[20%] right-[-5%] w-[35%] h-[35%] bg-purple-600/10 rounded-full blur-[100px]" style={{ animation: 'float 8s infinite alternate' }} />
                <div className="absolute top-[40%] left-[30%] w-[30%] h-[30%] bg-emerald-600/5 rounded-full blur-[110px]" style={{ animation: 'float 12s infinite alternate-reverse' }} />
            </div>

            {/* Navigation */}
            <nav className={`fixed w-full z-50 transition-all duration-300 ${scrolled ? 'py-3 bg-slate-950/80 backdrop-blur-xl border-b border-white/5' : 'py-5 bg-transparent'}`}>
                <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 cursor-pointer group" onClick={() => navigate('/')}>
                        <div className="bg-gradient-to-tr from-blue-600 to-emerald-500 p-1.5 rounded-lg shadow-lg shadow-blue-500/20 group-hover:scale-110 transition-transform">
                            <GitMerge className="text-white w-6 h-6" />
                        </div>
                        <span className="text-2xl font-black tracking-tighter text-white font-outfit notranslate" translate="no">Git Going</span>
                    </div>

                    <div className="hidden md:flex items-center gap-8">
                        {['Features', 'Reviews'].map((item) => (
                            <a
                                key={item}
                                href={`#${item.toLowerCase()}`}
                                className="text-sm font-medium text-slate-400 hover:text-blue-400 transition-colors"
                            >
                                {item}
                            </a>
                        ))}
                    </div>

                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => navigate('/login')}
                            className="text-sm font-bold text-slate-300 hover:text-white transition-colors"
                        >
                            <span>Login</span>
                        </button>
                        <button
                            onClick={() => navigate('/login')}
                            className="glass-morphism px-6 py-2.5 rounded-full text-sm font-bold text-white hover:bg-white/10 transition-all border border-white/10 hover:border-white/20 shadow-xl"
                        >
                            <span>Get Started</span>
                        </button>
                    </div>
                </div>
            </nav>

            {/* Hero Section */}
            <section className="relative pt-40 pb-24 lg:pt-56 lg:pb-40 overflow-hidden">
                <div className="max-w-7xl mx-auto px-6 relative z-10 text-center">
                    <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full glass border border-white/10 mb-10 floating">
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                        </span>
                        <span className="text-[10px] font-bold text-blue-300 tracking-[0.2em] uppercase">Phase 6.5 Architect Mode Enabled</span>
                    </div>

                    <h1 className="text-6xl md:text-8xl font-black tracking-tight text-white mb-8 font-outfit leading-[1.05] drop-shadow-2xl">
                        <span>Got Git tangled?</span><br />
                        <span className="text-blue-400">Git going</span> <span>now!</span>
                    </h1>

                    <p className="text-slate-300 text-lg md:text-2xl mb-12 max-w-3xl mx-auto leading-relaxed font-medium">
                        <span>Don't let logic conflicts ruin your hard work.</span><br className="hidden md:block" />
                        <span>Our AI Architect analyzes every risk factor before you commit.</span>
                    </p>

                    <div className="flex flex-col sm:flex-row justify-center gap-6">
                        <button onClick={() => navigate('/login')} className="px-10 py-5 bg-white text-slate-950 rounded-2xl font-bold text-lg hover:scale-105 transition-all shadow-2xl shadow-white/10 flex items-center justify-center gap-2">
                            <Zap className="w-5 h-5 fill-current" />
                            <span>Get Started Now</span>
                        </button>
                    </div>

                    <div className="mt-20 flex flex-wrap justify-center gap-x-12 gap-y-6 opacity-40">
                        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest"><Cpu className="w-4 h-4" /> <span>Silicon Logic</span></div>
                        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest"><Shield className="w-4 h-4" /> <span>Secure Vault</span></div>
                        <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest"><Rocket className="w-4 h-4" /> <span>Instant Deployment</span></div>
                    </div>
                </div>
            </section>

            {/* Video Showcase Section */}
            <section id="demo" className="relative z-10 py-12">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="grid md:grid-cols-3 gap-8">
                        {[
                            {
                                title: "Quick Demo",
                                id: "61WrOyDGurg",
                                icon: PlayCircle,
                                color: "blue",
                                description: "Watch how Git Going analyzes your code in 2 minutes."
                            },
                            {
                                title: "Fix Conflicts",
                                id: "sTcICRdtrD8",
                                icon: GitMerge,
                                color: "emerald",
                                description: "See the visual conflict resolution in action."
                            },
                            {
                                title: "Methodology",
                                id: "DcP9MqCCM2Y",
                                icon: Sparkles,
                                color: "purple",
                                description: "Understanding the Socrates & Apollon methodology."
                            }
                        ].map((video, idx) => (
                            <div
                                key={idx}
                                onClick={() => setActiveVideoId(video.id)}
                                className="group cursor-pointer glass-morphism p-8 rounded-[2rem] border border-white/5 hover:border-white/20 transition-all hover:-translate-y-2"
                            >
                                <div className={`w-12 h-12 rounded-2xl bg-${video.color}-500/10 border border-${video.color}-500/20 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                                    <video.icon className={`w-6 h-6 text-${video.color}-400`} />
                                </div>
                                <h3 className="text-xl font-bold text-white mb-3 font-outfit"><span>{video.title}</span></h3>
                                <p className="text-sm text-slate-400 mb-6 leading-relaxed"><span>{video.description}</span></p>
                                <div className="flex items-center gap-2 text-blue-400 text-sm font-bold">
                                    <span>Watch Video</span>
                                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Video Modal Overlay */}
                {activeVideoId && (
                    <div
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300"
                        onClick={() => setActiveVideoId(null)}
                    >
                        <div
                            className="relative w-full max-w-5xl aspect-video bg-black rounded-[2rem] overflow-hidden shadow-2xl border border-white/10 animate-in zoom-in-95 duration-300"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setActiveVideoId(null)}
                                className="absolute top-6 right-6 z-10 p-2 bg-black/50 hover:bg-black/80 text-white rounded-full backdrop-blur-md transition-all hover:scale-110 active:scale-90"
                            >
                                <X className="w-6 h-6" />
                            </button>
                            <iframe
                                className="w-full h-full"
                                src={`https://www.youtube.com/embed/${activeVideoId}?autoplay=1`}
                                title="Git Going Demo"
                                frameBorder="0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                            />
                        </div>
                    </div>
                )}
            </section>

            {/* Notice Section */}
            <section className="relative z-10 max-w-7xl mx-auto px-6 -mt-8 mb-24">
                <div className="glass-morphism p-6 rounded-[2.5rem] border border-blue-500/20 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6 group hover:border-blue-500/40 transition-all duration-500">
                    <div className="flex items-center gap-5">
                        <div className="bg-emerald-600/20 p-4 rounded-2xl border border-emerald-500/30 group-hover:rotate-12 transition-transform">
                            <Shield className="w-6 h-6 text-emerald-400" />
                        </div>
                        <div>
                            <span className="text-[10px] font-black text-emerald-400 uppercase tracking-[0.3em] mb-1.5 block">Security Protocol v6.5</span>
                            <h3 className="text-xl font-bold text-white group-hover:text-emerald-300 transition-colors"><span>🛡️ Real-time Secret Scanning Enabled</span></h3>
                        </div>
                    </div>
                    <div className="flex items-center gap-4 bg-slate-900/50 px-6 py-4 rounded-2xl border border-white/5 flex-1 max-w-2xl">
                        <span className="relative flex h-2 w-2 flex-shrink-0">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                        </span>
                        <div className="text-slate-300 text-[10px] md:text-xs font-medium leading-relaxed">
                            <p className="mb-1"><span>✅</span> <strong>Financial Loss Prevention</strong><span>: Blocks exposed API keys (Google, OpenAI) instantly.</span></p>
                            <p className="mb-1"><span>✅</span> <strong>Database-Level Protection</strong><span>: Rules enforced at the lowest level.</span></p>
                            <p><span>✅</span> <strong>Zero Latency</strong><span>: Checks performed during commit pre-flight.</span></p>
                        </div>
                    </div>
                </div>
            </section>


            {/* Comparison Section: Logic vs AI */}
            <section className="py-24 relative overflow-hidden">
                {/* Background Glow */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[500px] bg-blue-600/5 rounded-full blur-[120px] pointer-events-none" />

                <div className="max-w-7xl mx-auto px-6 relative z-10">
                    <div className="text-center mb-16">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/50 border border-slate-700 text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-6">
                            Why Choose Git Going?
                        </div>
                        <h2 className="text-3xl md:text-5xl font-black text-white mb-6 font-outfit">
                            <span>Precision over</span> <span className="text-slate-500 line-through decoration-red-500/50"><span>Probability</span></span>.
                        </h2>
                        <p className="text-lg text-slate-400 max-w-2xl mx-auto">
                            <span>While LLMs guess based on patterns, Git Going operates on absolute facts from your repository.</span>
                        </p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
                        {/* Generic AI - "Bad" Side */}
                        <div className="p-8 rounded-3xl bg-slate-900/30 border border-white/5 relative overflow-hidden group hover:border-red-500/20 transition-all">
                            <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            <h3 className="text-xl font-bold text-slate-400 mb-8 flex items-center gap-3">
                                <span className="w-2 h-2 rounded-full bg-red-500/50" />
                                <span>Probabilistic AI</span>
                            </h3>
                            <div className="space-y-6">
                                <div>
                                    <h4 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-1"><span>Mechanism</span></h4>
                                    <p className="text-slate-300"><span>Probabilistic Inference</span> <br /><span className="text-xs text-slate-500"><span>(Guessing based on patterns)</span></span></p>
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-1"><span>Reliability</span></h4>
                                    <p className="text-red-400/80 font-medium"><span>Occasional Hallucinations</span></p>
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-1"><span>Speed</span></h4>
                                    <p className="text-slate-400 text-sm">Contact support: <span className="text-blue-400">SigDingir@gmail.com</span></p>
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-1"><span>Privacy</span></h4>
                                    <p className="text-slate-300"><span>Risk of Data Leakage</span></p>
                                </div>
                            </div>
                        </div>

                        {/* Git Going - "Good" Side */}
                        <div className="p-8 rounded-3xl bg-blue-950/20 border border-blue-500/30 relative overflow-hidden shadow-2xl shadow-blue-900/10">
                            <div className="absolute -top-20 -right-20 w-64 h-64 bg-blue-500/10 blur-[80px] rounded-full pointer-events-none" />
                            <h3 className="text-2xl font-black text-white mb-8 flex items-center gap-3">
                                <CheckCircle2 className="w-6 h-6 text-blue-400 fill-blue-500/20" />
                                <span>Git Going</span>
                                <span className="text-xs font-bold text-blue-300 ml-auto bg-blue-500/20 px-3 py-1 rounded-full border border-blue-500/30">LOGIC DRIVEN</span>
                            </h3>
                            <div className="space-y-6">
                                <div className="group">
                                    <h4 className="text-sm font-bold text-blue-500/70 uppercase tracking-widest mb-1 group-hover:text-blue-400 transition-colors"><span>Mechanism</span></h4>
                                    <p className="text-white font-medium text-lg"><span>Deterministic Logic</span> <br /><span className="text-xs text-blue-300/60 font-medium"><span>(GitHub API Fact-check)</span></span></p>
                                </div>
                                <div className="group">
                                    <h4 className="text-sm font-bold text-blue-500/70 uppercase tracking-widest mb-1 group-hover:text-blue-400 transition-colors"><span>Reliability</span></h4>
                                    <p className="text-emerald-400 font-bold text-lg flex items-center gap-2">
                                        <span>100% Fact-based</span>
                                        <Check className="w-4 h-4" />
                                    </p>
                                </div>
                                <div className="group">
                                    <h4 className="text-sm font-bold text-blue-500/70 uppercase tracking-widest mb-1 group-hover:text-blue-400 transition-colors"><span>Speed</span></h4>
                                    <p className="text-white font-medium text-lg"><span>Instant Response</span> <span className="text-sm text-blue-300/60"><span>(Zero-lag)</span></span></p>
                                </div>
                                <div className="group">
                                    <h4 className="text-sm font-bold text-blue-500/70 uppercase tracking-widest mb-1 group-hover:text-blue-400 transition-colors"><span>Privacy</span></h4>
                                    <p className="text-white font-medium text-lg flex items-center gap-2">
                                        <span>Secure Execution</span>
                                        <Shield className="w-4 h-4 text-blue-400" />
                                    </p>
                                    <p className="text-xs text-blue-300/60 mt-1"><span>Data never leaves your environment.</span></p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Live Demo Section */}
            <LiveDemoSection />

            {/* Features Section */}
            <section id="features" className="py-32 relative">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="flex flex-col md:flex-row items-end justify-between mb-20 gap-8">
                        <div className="max-w-2xl text-left">
                            <h2 className="text-4xl md:text-5xl font-black text-white mb-6 font-outfit leading-tight">
                                <span>Integrated perfectly</span><br />
                                <span className="text-blue-500">in your Sidebar</span>.
                            </h2>
                            <p className="text-slate-400 text-xl font-light">
                                <span>Stop switching between browser and terminal. Git Going resolves conflicts right where you code, in real-time.</span>
                            </p>
                        </div>
                        <div className="flex items-center gap-4 text-slate-500 font-mono text-sm">
                            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
                            <span>Analyzing Repositories...</span>
                        </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8">
                        {[
                            { icon: Zap, title: "Eliminate Repetitive Work", color: "blue", text: "Automate conflict reviews and simple merges. Focus only on creative design and high-value implementation." },
                            { icon: Shield, title: "Risk-free Integration", color: "purple", text: "Verifies integrity from an architectural perspective. Prevent unexpected side effects before deployment." },
                            { icon: Rocket, title: "CI/CD Synergy", color: "emerald", text: "Preemptively defend against build breakers. Eliminate pipeline bottlenecks and dramatically improve deployment speed." }
                        ].map((feature, idx) => (
                            <div key={idx} className="group relative p-10 rounded-[2.5rem] glass overflow-hidden transition-all duration-500 hover:-translate-y-2">
                                <div className="absolute inset-0 bg-gradient-to-br from-blue-600/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                                <div className={`w-16 h-16 mb-8 rounded-2xl flex items-center justify-center bg-${feature.color}-500/10 border border-${feature.color}-500/20`}>
                                    <feature.icon className={`w-8 h-8 text-${feature.color}-400`} />
                                </div>
                                <h3 className="text-2xl font-bold text-white mb-4 font-outfit"><span>{feature.title}</span></h3>
                                <p className="text-slate-400 leading-relaxed font-light"><span>{feature.text}</span></p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Terminal Preview Section */}
            <section className="py-24 border-y border-white/5 bg-slate-950/30">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="glass p-1 rounded-[3rem] overflow-hidden">
                        <div className="flex flex-col md:flex-row items-stretch">
                            <div className="flex-1 p-12 md:p-20">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-bold uppercase tracking-widest mb-8">
                                    <span>Inside the Engine</span>
                                </div>
                                <h2 className="text-4xl md:text-5xl font-black text-white mb-8 font-outfit leading-tight">
                                    <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">Black Box</span><br />
                                    <span>Invisible, Infinite, Impeccable.</span>
                                </h2>
                                <div className="space-y-6">
                                    {[
                                        "Supabase Edge Functions for perfect IP security",
                                        "Built-in Self-Healing Logic",
                                        "Seamless integration with VS Code",
                                    ].map((text, i) => (
                                        <div key={i} className="flex items-center gap-4 group">
                                            <div className="w-6 h-6 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center group-hover:scale-110 transition-transform flex-shrink-0">
                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                            </div>
                                            <span className="text-slate-300 font-light truncate">{text}</span>
                                        </div>
                                    ))}
                                </div>

                            </div>

                            <div className="flex-1 bg-slate-950 p-8 md:p-12 relative flex flex-col justify-center min-h-[400px]">
                                {/* Terminal UI */}
                                <div className="bg-slate-900 rounded-2xl border border-white/10 shadow-2xl overflow-hidden shimmer relative z-10">
                                    <div className="bg-slate-800/50 px-5 py-3 border-b border-white/5 flex items-center justify-between">
                                        <div className="flex gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-red-500/50"></div>
                                            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/50"></div>
                                            <div className="w-2.5 h-2.5 rounded-full bg-green-500/50"></div>
                                        </div>
                                        <span className="text-slate-500 font-mono text-[10px]">git-going-cli — v6.5</span>
                                    </div>
                                    <div className="p-8 pb-12">
                                        <TypingTerminal />
                                    </div>
                                </div>
                                {/* Decorative elements */}
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-[80%] bg-blue-500/20 blur-[100px] rounded-full pointer-events-none" />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Review Section */}
            <ReviewSection />

            {/* Pricing Section */}
            <section id="pricing" className="py-32 relative">
                <div className="max-w-7xl mx-auto px-6">
                    <div className="text-center mb-20">
                        <h2 className="text-4xl md:text-6xl font-black text-white mb-6 font-outfit">
                            <span>Pricing</span>
                        </h2>
                        <p className="text-lg md:text-xl text-slate-400 max-w-2xl mx-auto">
                            <span>Start with the perfect plan for your growth stage.</span>
                        </p>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                        {/* Free Plan */}
                        <div className="relative group">
                            <div className="absolute inset-0 bg-gradient-to-b from-slate-700/20 to-transparent rounded-3xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                            <div className="relative bg-slate-950/50 backdrop-blur-sm border border-white/10 rounded-3xl p-8 hover:border-slate-500/30 transition-all duration-300 h-full flex flex-col">
                                <div className="mb-6">
                                    <span className="text-xs font-bold text-slate-400 tracking-widest uppercase">Starter</span>
                                    <h3 className="text-2xl font-bold text-white mt-2">Free</h3>
                                </div>
                                <div className="mb-8">
                                    <span className="text-4xl font-black text-white">$0</span>
                                    <span className="text-slate-500 text-sm"> / forever</span>
                                </div>
                                <p className="text-slate-400 mb-8 text-sm leading-relaxed flex-grow">
                                    <span>Essential tools for open source contributors.</span>
                                </p>
                                <ul className="space-y-3 mb-8">
                                    <li className="flex items-center gap-3 text-sm text-slate-300 font-bold">
                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                                        <span>TS / JS Support Only</span>
                                    </li>
                                    {['Public Repositories Only', 'Basic Conflict Detection', '5 Auto-fixes / Month', 'Personal Support'].map((feature, i) => (
                                        <li key={i} className="flex items-center gap-3 text-sm text-slate-300">
                                            <Check className="w-4 h-4 text-slate-500 flex-shrink-0" />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                    <li className="flex items-center gap-3 text-sm text-slate-500 opacity-50">
                                        <Check className="w-4 h-4 flex-shrink-0" />
                                        <span className="line-through">SQL / Server Integrity</span>
                                    </li>
                                </ul>
                                <button
                                    onClick={() => navigate('/login')}
                                    className="w-full py-3 bg-white/5 border border-white/10 rounded-xl text-white font-semibold hover:bg-white/10 transition-colors mt-auto"
                                >
                                    Start for Free
                                </button>
                            </div>
                        </div>
                        {/* Individual Developer - Featured */}
                        <div className="relative group">
                            <div className="absolute -inset-1 bg-gradient-to-b from-blue-500 to-emerald-500 rounded-3xl blur opacity-30 group-hover:opacity-50 transition-opacity duration-500" />
                            <div className="relative bg-slate-900 border border-blue-500/30 rounded-3xl p-8 ring-2 ring-blue-500/20 h-full flex flex-col">
                                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                                    <span className="bg-gradient-to-r from-blue-500 to-emerald-500 text-white text-xs font-bold px-4 py-1 rounded-full shadow-lg">
                                        MOST POPULAR
                                    </span>
                                </div>
                                <div className="mb-6 pt-2">
                                    <span className="text-xs font-bold text-blue-400 tracking-widest uppercase">Individual</span>
                                    <h3 className="text-2xl font-bold text-white mt-2">Individual</h3>
                                </div>
                                <div className="mb-8">
                                    <span className="text-4xl font-black text-white">$19</span>
                                    <span className="text-slate-500 text-sm"> / mo</span>
                                </div>
                                <p className="text-slate-400 mb-8 text-sm leading-relaxed flex-grow">
                                    <span>Perfect for solo builders focused on private growth.</span>
                                </p>
                                <ul className="space-y-3 mb-8">
                                    <li className="flex items-center gap-3 text-sm text-blue-300 font-bold">
                                        <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
                                        <span>Full TS / JS Architecture Support</span>
                                    </li>
                                    {['Unlimited Private Repos', 'Unlimited Code Analysis', 'Advanced AI Resolution', 'Pre-PR Web Preview', 'SQL / Server Integrity Check'].map((feature, i) => (
                                        <li key={i} className="flex items-center gap-3 text-sm text-slate-300">
                                            <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                </ul>
                                <button
                                    onClick={() => navigate('/login')}
                                    className="w-full py-3 bg-gradient-to-r from-blue-500 to-emerald-500 rounded-xl text-white font-bold hover:opacity-90 transition-opacity shadow-lg shadow-blue-500/20 mt-auto"
                                >
                                    Get Started
                                </button>
                            </div>
                        </div>

                        {/* Small Team */}
                        <div className="relative group">
                            <div className="absolute inset-0 bg-gradient-to-b from-emerald-500/20 to-transparent rounded-3xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                            <div className="relative bg-slate-900/50 backdrop-blur-sm border border-white/10 rounded-3xl p-8 hover:border-emerald-500/30 transition-all duration-300 h-full flex flex-col">
                                <div className="mb-6">
                                    <span className="text-xs font-bold text-emerald-400 tracking-widest uppercase">Team</span>
                                    <h3 className="text-2xl font-bold text-white mt-2">Small Team</h3>
                                </div>
                                <div className="mb-8">
                                    <span className="text-4xl font-black text-white">$79</span>
                                    <span className="text-slate-500 text-sm"> / mo</span>
                                </div>
                                <p className="text-slate-400 mb-8 text-sm leading-relaxed flex-grow">
                                    <span>Collaboration plan for professional team sync.</span>
                                </p>
                                <ul className="space-y-3 mb-8">
                                    <li className="flex items-center gap-3 text-sm text-emerald-300 font-bold">
                                        <Cpu className="w-4 h-4 text-emerald-400 shrink-0" />
                                        <span>Advanced Architecture Scrutiny</span>
                                    </li>
                                    {['Collaborative Workspace', 'SQL / Server Integrity Check', 'Teammate Conflict Prediction', 'Pre-PR Web Preview', 'Priority Support'].map((feature, i) => (
                                        <li key={i} className="flex items-center gap-3 text-sm text-slate-300">
                                            <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                </ul>
                                <button
                                    onClick={() => navigate('/login')}
                                    className="w-full py-3 bg-white/5 border border-white/10 rounded-xl text-white font-semibold hover:bg-white/10 transition-colors mt-auto"
                                >
                                    Get Started
                                </button>
                            </div>
                        </div>

                        {/* Enterprise */}
                        <div className="relative group">
                            <div className="absolute inset-0 bg-gradient-to-b from-purple-500/20 to-transparent rounded-3xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                            <div className="relative bg-slate-900/50 backdrop-blur-sm border border-white/10 rounded-3xl p-8 hover:border-purple-500/30 transition-all duration-300 h-full flex flex-col">
                                <div className="mb-6">
                                    <span className="text-xs font-bold text-purple-400 tracking-widest uppercase">Corporate</span>
                                    <h3 className="text-2xl font-bold text-white mt-2">Enterprise</h3>
                                </div>
                                <div className="mb-8">
                                    <span className="text-4xl font-black text-white">Contact Us</span>
                                </div>
                                <p className="text-slate-400 mb-8 text-sm leading-relaxed">
                                    <span>Custom standalone solutions for high-security environments.</span>
                                </p>
                                <ul className="space-y-3 mb-8">
                                    <li className="flex items-center gap-3 text-sm text-purple-300 font-bold">
                                        <Zap className="w-4 h-4 text-purple-400 shrink-0" />
                                        <span>Multi-Language Custom Support</span>
                                    </li>
                                    {[
                                        'Air-Gapped / Offline Support',
                                        'SQL / Server Integrity Check',
                                        'Custom Org Rule-sets',
                                        'Pre-PR Web Preview',
                                        'Dedicated Success Manager'
                                    ].map((feature, i) => (
                                        <li key={i} className="flex items-center gap-3 text-sm text-slate-300">
                                            <Check className="w-4 h-4 text-purple-400 flex-shrink-0" />
                                            <span>{feature}</span>
                                        </li>
                                    ))}
                                </ul>
                                <a
                                    href="mailto:SigDingir@gmail.com"
                                    className="w-full py-3 bg-white/5 border border-white/10 rounded-xl text-white font-semibold hover:bg-white/10 transition-colors mt-auto text-center"
                                >
                                    Contact Sales
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section id="waitlist" className="py-40 relative">
                <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
                    <h2 className="text-4xl md:text-7xl font-black text-white mb-10 font-outfit whitespace-normal md:whitespace-nowrap">
                        <span>2026, The New Standard.</span>
                    </h2>
                    <p className="text-xl md:text-2xl text-slate-400 mb-16 font-light leading-relaxed">
                        <span>Be the first to experience Git Going and widen the productivity gap.</span><br />
                        <span className="text-emerald-400 font-bold"><span>Enjoy true freedom with conflict-free code.</span></span>
                    </p>

                    <div className="max-w-xl mx-auto flex justify-center">
                        <button
                            onClick={() => navigate('/login')}
                            className="relative group px-8 py-4 bg-white text-slate-950 font-black rounded-2xl hover:bg-blue-50 transition-all shadow-xl shadow-white/10 active:scale-95 flex items-center gap-3 overflow-hidden"
                        >
                            <Zap className="w-6 h-6 fill-current text-yellow-300" />
                            <span>Join Now</span>
                            <ArrowRight className="w-6 h-6 group-hover:translate-x-1 transition-transform" />
                        </button>
                    </div>
                    <p className="mt-8 text-xs text-slate-600 tracking-widest uppercase"><span>Powered by APOLLON System Architecture (v9.8 Stability)</span></p>
                </div>
            </section>

            {/* Footer */}
            <footer className="py-20 border-t border-white/5 bg-slate-950/50 relative z-10">
                <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-8">
                    <div className="flex items-center gap-2">
                        <GitMerge className="text-blue-500 w-5 h-5" />
                        <span className="text-lg font-bold text-white font-outfit"><span>Git Going</span></span>
                    </div>
                    <p className="text-sm text-slate-500"><span>&copy; 2026 SoulNest. All rights reserved.</span></p>
                    <div className="flex gap-8">
                        {['Terms', 'Privacy', 'Refund'].map(item => (
                            <a
                                key={item}
                                href={`/${item.toLowerCase()}`}
                                className="text-sm text-slate-500 hover:text-white transition-colors"
                            >
                                {item === 'Refund' ? 'Refund Policy' : item}
                            </a>
                        ))}
                    </div>
                    <a href="mailto:SigDingir@gmail.com" className="text-sm text-slate-500 hover:text-white transition-colors">
                        <span>SigDingir@gmail.com</span>
                    </a>
                </div>
            </footer>
        </div>
    );
};

export default LandingPage;
