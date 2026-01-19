import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitHubService } from '../lib/github';
import { supabase } from '../lib/supabase';
import RepositoryCard from '../components/RepositoryCard';
import FileBrowser from '../components/FileBrowser';
import { CommitModal } from '../components/github/CommitModal';
import { Plus, Github, Loader2, Shield, Zap, LogOut } from 'lucide-react';

const RepositoriesPage = () => {
    const [linkedRepos, setLinkedRepos] = useState<any[]>([]);
    const [availableRepos, setAvailableRepos] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [linking, setLinking] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [browsingRepo, setBrowsingRepo] = useState<any | null>(null);
    const [showCreateRepoModal, setShowCreateRepoModal] = useState(false);
    const [newRepoData, setNewRepoData] = useState({ name: '', description: '', private: false });
    const [creatingRepo, setCreatingRepo] = useState(false);
    const [needsGitHubConnection, setNeedsGitHubConnection] = useState(false);
    const [showCommitModalForNewRepo, setShowCommitModalForNewRepo] = useState(false);
    const [newlyCreatedRepo, setNewlyCreatedRepo] = useState<any | null>(null);
    const [repoCreationError, setRepoCreationError] = useState<string | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        const checkAuth = async () => {
            console.log('[Auth] RepositoriesPage checkAuth start');
            const isDemo = localStorage.getItem('gitgoing_demo_mode') === 'true';
            if (isDemo) {
                console.log('[Auth] Demo mode detected');
                loadData();
                return;
            }

            if (!supabase) {
                console.error('[Auth] Supabase client missing');
                return;
            }
            const { data: { session } } = await supabase.auth.getSession();
            console.log('[Auth] getSession result:', { hasSession: !!session });

            if (session) {
                loadData();
            } else {
                console.log('[Auth] No session, listening for auth change...');
                const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
                    console.log('[Auth] State Change in RepositoriesPage:', event, { hasSession: !!session });
                    if (session) {
                        loadData();
                        subscription.unsubscribe();
                    } else if (event === 'SIGNED_OUT') {
                        navigate('/login');
                    }
                });

                setTimeout(async () => {
                    if (!supabase) return;
                    const { data: { session: finalSession } } = await supabase.auth.getSession();
                    console.log('[Auth] Safety timeout check:', { hasSession: !!finalSession });
                    if (!finalSession) {
                        console.warn('[Auth] Safety timeout: Redirecting to login');
                        navigate('/login');
                    }
                }, 3000); // Increased to 3s for slower connections
            }
        };
        checkAuth();
    }, [navigate]);

    const loadData = async () => {
        setLoading(true);
        setNeedsGitHubConnection(false);
        setError(null);

        // Demo Mode Handling
        if (localStorage.getItem('gitgoing_demo_mode') === 'true') {
            setLinkedRepos([{
                id: 'demo-1',
                repo_name: 'demo-user/demo-repo',
                full_name: 'demo-user/demo-repo',
                description: 'A demo repository for testing',
                updated_at: new Date().toISOString()
            }]);
            setLoading(false);
            return;
        }

        try {
            const github = await GitHubService.create();
            const linked = await github.getLinkedRepositories();
            setLinkedRepos(linked);
        } catch (err: any) {
            console.error(err);
            if (err.message === 'GITHUB_TOKEN_MISSING') {
                setNeedsGitHubConnection(true);
            } else {
                setError(err.message);
            }
        } finally {
            setLoading(false);
        }
    };

    const fetchAvailableRepos = async () => {
        setLinking(true);

        if (localStorage.getItem('gitgoing_demo_mode') === 'true') {
            // Mock available repos for demo
            setAvailableRepos([
                { id: 'demo-2', full_name: 'demo-user/another-repo', description: 'Another demo repo', owner: { login: 'demo-user' }, private: false, default_branch: 'main' }
            ]);
            setShowAddModal(true);
            setLinking(false);
            return;
        }

        try {
            const github = await GitHubService.create();
            const repos = await github.getUserRepositories();
            // Filter out already linked repos based on repo_id
            const linkedIds = new Set(linkedRepos.map(r => r.repo_id));
            const available = repos.filter((r: any) => !linkedIds.has(r.id));
            setAvailableRepos(available);
            setShowAddModal(true);
        } catch (err: any) {
            console.error(err);
            if (err.message === 'GITHUB_TOKEN_MISSING') {
                setNeedsGitHubConnection(true);
            } else {
                alert('Failed to fetch GitHub repositories. ' + err.message);
            }
        } finally {
            setLinking(false);
        }
    };

    const handleLink = async (repo: any) => {
        if (!confirm(`Do you want to link the repository ${repo.full_name}?`)) return;

        try {
            const github = await GitHubService.create();
            await github.linkRepository(repo);
            // Refresh list
            loadData();
            // Remove from available list locally to update UI immediately
            setAvailableRepos(prev => prev.filter(r => r.id !== repo.id));
        } catch (err: any) {
            alert('Failed to link repository: ' + err.message);
        }
    };

    const connectGitHub = async () => {
        if (!supabase) return;
        setLoading(true);
        try {
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'github',
                options: {
                    // Use origin for extension compatibility
                    redirectTo: window.location.origin,
                    scopes: 'repo',
                },
            });
            if (error) throw error;
        } catch (err: any) {
            alert('GitHub connection failed: ' + err.message);
            setLoading(false);
        }
    };

    const handleUnlink = async (id: string) => {
        if (!confirm('Are you sure you want to unlink this repository?')) return;

        try {
            const github = await GitHubService.create();
            await github.unlinkRepository(id);
            setLinkedRepos(prev => prev.filter(r => r.id !== id));
        } catch (err: any) {
            alert('Failed to unlink repository: ' + err.message);
        }
    };

    // Suggest initial file path based on repository name
    const suggestInitialFilePath = (repoName: string): string => {
        const lowerName = repoName.toLowerCase();

        // Detect language based on keywords
        if (lowerName.includes('typescript')) return 'src/index.ts';
        if (lowerName.includes('react') || lowerName.includes('vue') || lowerName.includes('angular')) return 'src/App.tsx';
        if (lowerName.includes('node') || lowerName.includes('express')) return 'src/index.js';

        // Default for web projects
        return 'src/index.tsx';
    };

    const handleCreateRepo = async (e: React.FormEvent) => {
        e.preventDefault();
        setRepoCreationError(null);
        setCreatingRepo(true);
        try {
            const github = await GitHubService.create();
            const repo = await github.createRepository(newRepoData.name, newRepoData.description, newRepoData.private);
            await github.linkRepository(repo);
            setShowCreateRepoModal(false);
            setNewRepoData({ name: '', description: '', private: false });
            loadData();

            // Store repo info and open CommitModal for first file creation
            setNewlyCreatedRepo(repo);
            setShowCommitModalForNewRepo(true);
            alert('Repository successfully created! 🚀\n\nNow create your first file to get started.');
        } catch (err: any) {
            const errorMsg = err.message || 'Failed to create repository. Please try again.';
            setRepoCreationError(errorMsg);
            console.error('Repository creation error:', err);
        } finally {
            setCreatingRepo(false);
        }
    };

    const handleCommitToNewRepo = async (repoData: { name: string; description: string; isPrivate: boolean }, message: string, filePath: string) => {
        if (!newlyCreatedRepo) return;

        try {
            const github = await GitHubService.create();
            await github.commitChanges(
                newlyCreatedRepo.owner.login,
                newlyCreatedRepo.name,
                newlyCreatedRepo.default_branch,
                [{ path: filePath, content: '// File created via Git Going\n// Add your code here' }],
                message
            );
            setShowCommitModalForNewRepo(false);
            setNewlyCreatedRepo(null);
            alert('Your first file has been created successfully! 🎉\n\nRepository: ' + newlyCreatedRepo.full_name);
        } catch (error: any) {
            console.error(error);
            alert('Operation failed: ' + error.message);
        }
    };

    return (
        <div className="p-8 max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2">Repository Management</h1>
                    <p className="text-slate-400">Manage and analyze your connected GitHub repositories.</p>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        onClick={async () => {
                            if (supabase) {
                                await supabase.auth.signOut();
                            }
                            localStorage.removeItem('gitgoing_demo_mode');
                            navigate('/login');
                        }}
                        className="flex items-center gap-2 bg-slate-800 hover:bg-red-600 text-slate-400 hover:text-white px-4 py-2.5 rounded-lg transition font-medium border border-slate-700 hover:border-red-500"
                    >
                        <LogOut className="w-4 h-4" />
                        Logout
                    </button>
                    <button
                        onClick={() => {
                            setShowCreateRepoModal(true);
                            setRepoCreationError(null);
                        }}
                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg transition font-medium shadow-lg shadow-blue-500/20"
                    >
                        <Plus className="w-5 h-5" />
                        New Repository
                    </button>
                    <button
                        onClick={fetchAvailableRepos}
                        disabled={linking}
                        className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-lg transition font-medium border border-slate-700"
                    >
                        {linking ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-4 h-4" />}
                        Link Existing
                    </button>
                </div>
            </div>

            {/* [v15.0] Monetization Banner */}
            <div className="mb-8 p-6 bg-gradient-to-r from-purple-900/40 to-blue-900/40 border border-purple-500/20 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-purple-500/20 rounded-xl">
                        <Zap className="w-6 h-6 text-purple-400" />
                    </div>
                    <div>
                        <h3 className="text-white font-bold text-lg">Upgrade to Git Going Pro</h3>
                        <p className="text-slate-400 text-sm">Enjoy unlimited analysis, advanced conflict detection, and priority support.</p>
                    </div>
                </div>
                <a
                    href="#"
                    onClick={(e) => {
                        e.preventDefault();
                        alert('LemonSqueezy checkout integration coming soon!');
                    }}
                    className="px-6 py-3 bg-white text-purple-900 font-bold rounded-xl hover:bg-purple-50 transition-colors shadow-lg"
                >
                    Upgrade to Pro
                </a>
            </div>

            {
                error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-lg mb-6">
                        {error}
                    </div>
                )
            }

            {
                needsGitHubConnection ? (
                    <div className="text-center py-20 bg-slate-800/50 rounded-2xl border border-slate-700/50 border-dashed">
                        <Github className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">GitHub Connection Required</h3>
                        <p className="text-slate-500 mb-6 max-w-md mx-auto">
                            To fetch repositories and analyze code, you need to connect your GitHub account.
                            Connection is possible even if you logged in with Google.
                        </p>
                        <button
                            onClick={connectGitHub}
                            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-3 rounded-lg transition font-medium border border-slate-700"
                        >
                            <Github className="w-5 h-5" />
                            Connect GitHub Account
                        </button>
                    </div>
                ) : loading ? (
                    <div className="flex justify-center py-20">
                        <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
                    </div>
                ) : linkedRepos.length === 0 ? (
                    <div className="text-center py-20 bg-slate-800/50 rounded-2xl border border-slate-700/50 border-dashed">
                        <Github className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                        <h3 className="text-xl font-bold text-white mb-2">No Linked Repositories</h3>
                        <p className="text-slate-500 mb-6">Connect a GitHub repository to start architectural analysis.</p>
                        <button
                            onClick={fetchAvailableRepos}
                            className="inline-flex items-center gap-2 text-blue-400 hover:text-blue-300 transition"
                        >
                            Link Your First Repository &rarr;
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {linkedRepos.map(repo => (
                            <RepositoryCard
                                key={repo.id}
                                repo={repo}
                                isLinked={true}
                                onUnlink={handleUnlink}
                                allRepos={linkedRepos}
                            />
                        ))}
                    </div>
                )
            }

            {/* Add Linked Repository Modal */}
            {
                showAddModal && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                        <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl">
                            <div className="p-6 border-b border-slate-800 flex items-center justify-between">
                                <h2 className="text-xl font-bold text-white">Select Repository to Link</h2>
                                <button
                                    onClick={() => setShowAddModal(false)}
                                    className="text-slate-400 hover:text-white"
                                >
                                    ✕
                                </button>
                            </div>
                            <div className="overflow-y-auto p-6 space-y-4">
                                {availableRepos.length === 0 ? (
                                    <p className="text-center text-slate-500 py-8">No repositories found.</p>
                                ) : (
                                    availableRepos.map(repo => (
                                        <RepositoryCard
                                            key={repo.id}
                                            repo={repo}
                                            isLinked={false}
                                            onLink={handleLink}
                                        />
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Create Repository Modal */}
            {
                showCreateRepoModal && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                        <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                            <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-800/50">
                                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                                    <Github className="w-5 h-5 text-blue-400" />
                                    Create New Repository
                                </h2>
                                <button onClick={() => { setShowCreateRepoModal(false); setRepoCreationError(null); }} className="text-slate-400 hover:text-white transition-colors">✕</button>
                            </div>
                            <form onSubmit={handleCreateRepo} className="p-6 space-y-6">
                                {/* Repository Path Info */}
                                <div className="bg-slate-800/50 border border-slate-700/50 p-3 rounded-lg">
                                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Repository Location</p>
                                    <p className="text-xs text-slate-300 font-mono">
                                        https://github.com/
                                        <span className="text-blue-400 font-bold">{newRepoData.name || 'your-repo-name'}</span>
                                    </p>
                                </div>

                                {/* Error Message Display */}
                                {repoCreationError && (
                                    <div className="bg-red-500/10 border border-red-500/30 p-3 rounded-lg flex gap-3">
                                        <div className="flex-shrink-0 mt-0.5">
                                            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500/20">
                                                <span className="text-red-400 text-xs">!</span>
                                            </div>
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-sm text-red-300 font-medium">Error</p>
                                            <p className="text-xs text-red-200 mt-1">{repoCreationError}</p>
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Repository Name</label>
                                    <input
                                        type="text"
                                        required
                                        value={newRepoData.name}
                                        onChange={e => {
                                            setNewRepoData({ ...newRepoData, name: e.target.value });
                                            if (repoCreationError) setRepoCreationError(null); // Clear error on input change
                                        }}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500/50 transition-all font-mono"
                                        placeholder="my-awesome-project"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Description <span className="text-slate-700">(Optional)</span></label>
                                    <textarea
                                        value={newRepoData.description}
                                        onChange={e => setNewRepoData({ ...newRepoData, description: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500/50 transition-all h-24 resize-none"
                                        placeholder="What does this repository do?"
                                    />
                                </div>
                                <div className="flex items-center justify-between p-4 bg-slate-950/50 rounded-xl border border-slate-800">
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-lg ${newRepoData.private ? 'bg-amber-500/10' : 'bg-emerald-500/10'}`}>
                                            <Shield className={`w-4 h-4 ${newRepoData.private ? 'text-amber-400' : 'text-emerald-400'}`} />
                                        </div>
                                        <div>
                                            <div className="text-sm font-bold text-white">Private Repository</div>
                                            <div className="text-[10px] text-slate-500 font-medium">Only you can see this.</div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setNewRepoData({ ...newRepoData, private: !newRepoData.private })}
                                        className={`w-12 h-6 rounded-full transition-all relative ${newRepoData.private ? 'bg-blue-600' : 'bg-slate-700'}`}
                                    >
                                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${newRepoData.private ? 'right-1' : 'left-1'}`} />
                                    </button>
                                </div>
                                <button
                                    type="submit"
                                    disabled={creatingRepo || !newRepoData.name.trim()}
                                    className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-xl transition-all shadow-xl shadow-blue-500/20 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {creatingRepo && <Loader2 className="w-4 h-4 animate-spin" />}
                                    {creatingRepo ? 'Creating...' : 'Create Repository'}
                                </button>
                            </form>
                        </div>
                    </div>
                )
            }

            {/* File Browser Modal */}
            {
                browsingRepo && (
                    <FileBrowser
                        repo={browsingRepo}
                        onClose={() => setBrowsingRepo(null)}
                    />
                )
            }

            {/* Commit Modal for New Repository */}
            {newlyCreatedRepo && (
                <CommitModal
                    isOpen={showCommitModalForNewRepo}
                    onClose={() => {
                        setShowCommitModalForNewRepo(false);
                        setNewlyCreatedRepo(null);
                    }}
                    onCommitToNewRepo={handleCommitToNewRepo}
                    title={`Create First File in ${newlyCreatedRepo.name}`}
                    defaultFilePath={suggestInitialFilePath(newlyCreatedRepo.name)}
                    defaultMessage={`feat: initialize repository with first file`}
                    isCreatingFile={true}
                    isNewRepo={true}
                />
            )}

            {/* Quick Usage Guide */}
            <div className="mt-16 bg-slate-800/30 rounded-3xl border border-slate-700/50 p-8 md:p-12 overflow-hidden relative">
                <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 blur-[80px] -mr-32 -mt-32" />
                <div className="relative z-10">
                    <div className="flex items-center gap-3 mb-8">
                        <div className="p-2 bg-blue-500/10 rounded-lg">
                            <Shield className="w-6 h-6 text-blue-400" />
                        </div>
                        <h2 className="text-2xl font-bold text-white">Git Going Quick Guide</h2>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8">
                        {[
                            {
                                step: "01",
                                title: "Link Repository",
                                desc: "Connect your GitHub account and add the repositories you want to analyze.",
                                icon: Github,
                                color: "blue"
                            },
                            {
                                step: "02",
                                title: "Architecture Analysis",
                                desc: "Diagnose project structure and logic conflicts with our AI analysis engine.",
                                icon: Shield,
                                color: "purple"
                            },
                            {
                                step: "03",
                                title: "Code Integration",
                                desc: "Review AI-suggested code and commit immediately with intelligent commit messages.",
                                icon: Zap,
                                color: "emerald"
                            }
                        ].map((item, idx) => (
                            <div key={idx} className="relative group">
                                <div className="text-4xl font-black text-slate-800 mb-4 group-hover:text-slate-700 transition-colors uppercase tracking-tighter">
                                    Step {item.step}
                                </div>
                                <div className={`w-12 h-12 rounded-xl bg-${item.color}-500/10 border border-${item.color}-500/20 flex items-center justify-center mb-4`}>
                                    <item.icon className={`w-6 h-6 text-${item.color}-400`} />
                                </div>
                                <h3 className="text-lg font-bold text-white mb-2">{item.title}</h3>
                                <p className="text-slate-400 text-sm leading-relaxed">
                                    {item.desc}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            {/* Opinion (Feedback) Section */}
            <section className="mt-20 pb-20 relative overflow-hidden">
                <div className="absolute inset-0 bg-blue-600/5 blur-[120px] -z-10 translate-y-20" />
                <div className="max-w-4xl mx-auto">
                    <div className="bg-slate-800/20 backdrop-blur-sm p-10 md:p-16 rounded-[3rem] border border-slate-700/50 relative">
                        <div className="text-center mb-12">
                            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/10 border border-blue-500/30 mb-6">
                                <Zap className="w-4 h-4 text-blue-400" />
                                <span className="text-sm font-bold text-blue-400">Better Service</span>
                            </div>
                            <h2 className="text-3xl md:text-4xl font-black text-white mb-6 font-outfit">
                                We Value Your <span className="text-blue-400">Feedback</span>.
                            </h2>
                            <p className="text-slate-400 text-sm md:text-base">
                                Let us know if you have any suggestions or feature requests to make Git Going better.<br />
                                Your feedback shapes the future of Git Going.
                            </p>
                        </div>

                        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); alert('Feedback received. Thank you!'); }}>
                            <div className="relative group">
                                <textarea
                                    placeholder="Write your suggestions here..."
                                    className="w-full h-40 bg-slate-950/50 border border-slate-700/50 rounded-2xl p-6 text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-all resize-none text-base"
                                />
                                <div className="absolute bottom-4 right-4 text-xs text-slate-600">
                                    Max 500 characters
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-4">
                                <input
                                    type="email"
                                    placeholder="Reply Email (Optional)"
                                    className="flex-1 bg-slate-950/50 border border-slate-700/50 rounded-xl px-6 py-4 text-white placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-all font-mono text-sm"
                                />
                                <button className="px-10 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-xl shadow-blue-500/20 active:scale-95 whitespace-nowrap">
                                    Send Feedback
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </section>
        </div >
    );
};

export default RepositoriesPage;
