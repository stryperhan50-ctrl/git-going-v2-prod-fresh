import { useState, useEffect } from 'react';
import { GitBranch, Clock, Trash2, Github, ChevronDown, ChevronUp, GitPullRequest, GitCompare, FilePlus, Download, Loader2 } from 'lucide-react';
import PullRequestList from './github/PullRequestList';
import BranchCompare from './github/BranchCompare';
import { CommitModal } from './github/CommitModal';
import { GitHubService } from '../lib/github';

interface RepositoryCardProps {
    repo: any;
    onUnlink?: (id: string) => void;
    onLink?: (repo: any) => void;
    onBrowse?: (repo: any) => void;
    onAnalyze?: (repo: any) => void;
    isLinked?: boolean;
    defaultShowCompare?: boolean;
    allRepos?: any[]; // Add this
}

const RepositoryCard: React.FC<RepositoryCardProps> = ({ repo, onUnlink, onLink, isLinked, defaultShowCompare = false, allRepos = [] }) => {
    const [showPRs, setShowPRs] = useState(false);
    const [showCompare, setShowCompare] = useState(defaultShowCompare);
    const [showCreateFile, setShowCreateFile] = useState(false);
    const [showCreateBranch, setShowCreateBranch] = useState(false);
    const [newBranchName, setNewBranchName] = useState('');
    const [isCreatingBranch, setIsCreatingBranch] = useState(false);

    const generateDefaultBranchName = () => {
        const now = new Date();
        const timestamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 8) + '-' + now.getHours().toString().padStart(2, '0') + now.getMinutes().toString().padStart(2, '0');
        return `feat/${timestamp}`;
    };

    useEffect(() => {
        if (showCreateBranch) {
            setNewBranchName(generateDefaultBranchName());
        }
    }, [showCreateBranch]);

    const handleCreateBranch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newBranchName) return;
        setIsCreatingBranch(true);
        try {
            const github = await GitHubService.create();
            await github.createBranch(repo.owner, repo.repo_name || repo.name, repo.default_branch, newBranchName);
            alert(`Branch '${newBranchName}' created successfully! 🌿`);
            setShowCreateBranch(false);
            setNewBranchName('');
        } catch (error: any) {
            alert('Failed to create branch: ' + error.message);
        } finally {
            setIsCreatingBranch(false);
        }
    };

    const handleCreateFile = async (message: string, filePath: string, options?: { useNewBranch?: boolean; newBranchName?: string; isPrivate?: boolean }) => {
        try {
            const github = await GitHubService.create();
            let targetBranch = repo.default_branch;

            // 0. Update Repository Visibility if changed
            if (options?.isPrivate !== undefined) {
                await github.updateRepository(repo.owner, repo.repo_name, { private: options.isPrivate });
            }

            if (options?.useNewBranch && options.newBranchName) {
                await github.createBranch(repo.owner, repo.repo_name, targetBranch, options.newBranchName);
                targetBranch = options.newBranchName;
            }

            await github.commitChanges(
                repo.owner,
                repo.repo_name,
                targetBranch,
                [{ path: filePath, content: '// New file created via Git Going Web UI' }],
                message
            );

            if (options?.useNewBranch && options.newBranchName) {
                const pr = await github.createPullRequest(
                    repo.owner,
                    repo.repo_name,
                    `[New File] ${filePath}`,
                    `Created a new file via web UI: \`${filePath}\``,
                    options.newBranchName,
                    repo.default_branch
                );
                alert(`Success! File created and PR opened.\nURL: ${pr.html_url}`);
                window.open(pr.html_url, '_blank');
            } else {
                alert('File committed successfully!');
            }
        } catch (error: any) {
            console.error(error);
            alert('Operation failed: ' + error.message);
            alert('Operation failed: ' + error.message);
        }
    };

    return (
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 hover:border-slate-600 transition-all group shadow-sm hover:shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                <div className="flex items-start gap-3">
                    <div className="p-2 bg-slate-700/50 rounded-lg group-hover:bg-slate-700 transition">
                        <Github className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-white flex items-center gap-2 flex-wrap">
                            <span className="break-all">{repo.repo_name || repo.name}</span>
                            {repo.private && (
                                <span className="px-2 py-0.5 bg-slate-700 text-slate-300 text-xs rounded-full border border-slate-600 flex-shrink-0 whitespace-nowrap">
                                    Private
                                </span>
                            )}
                        </h3>
                        <p className="text-slate-400 text-sm mt-1 line-clamp-2 min-h-[2.5rem]">
                            {repo.description || "No description provided."}
                        </p>
                    </div>
                </div>
                {isLinked ? (
                    <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                        <button
                            onClick={() => setShowCreateBranch(true)}
                            className="bg-purple-600/10 hover:bg-purple-600 text-purple-400 hover:text-white px-2.5 py-1.5 rounded-lg transition border border-purple-500/20 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap"
                            title="Create New Branch"
                        >
                            <GitBranch className="w-3.5 h-3.5" />
                            Branch
                        </button>
                        <button
                            onClick={() => setShowCompare(!showCompare)}
                            className={`px-2.5 py-1.5 rounded-lg transition border flex items-center gap-1.5 text-xs font-bold whitespace-nowrap ${showCompare
                                ? 'bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-500/20'
                                : 'bg-indigo-600/10 hover:bg-indigo-600 text-indigo-400 hover:text-white border-indigo-500/20'}`}
                            title="Compare Branch"
                        >
                            <GitCompare className="w-3.5 h-3.5" />
                            {showCompare ? 'Close' : 'Compare'}
                        </button>
                        <button
                            onClick={() => setShowCreateFile(true)}
                            className="bg-emerald-600/10 hover:bg-emerald-600 text-emerald-400 hover:text-white px-2.5 py-1.5 rounded-lg transition border border-emerald-500/20 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap"
                            title="Create New File"
                        >
                            <FilePlus className="w-3.5 h-3.5" />
                            New File
                        </button>
                        <button
                            onClick={() => {
                                const cloneUrl = `https://github.com/${repo.full_name}.git`;
                                navigator.clipboard.writeText(cloneUrl);
                                alert(`Copied to clipboard!\n${cloneUrl}`);
                            }}
                            className="bg-slate-700/50 hover:bg-slate-600 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg transition border border-slate-600/50 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap"
                            title="Copy Clone URL"
                        >
                            <Download className="w-3.5 h-3.5" />
                            Copy
                        </button>
                        <button
                            onClick={() => onUnlink?.(repo.id)}
                            className="bg-red-600/10 hover:bg-red-600 text-red-500 hover:text-white p-2 rounded-lg transition border border-red-500/20 flex items-center justify-center shrink-0"
                            title="Unlink Repository"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                ) : (
                    <button
                        onClick={() => onLink?.(repo)}
                        className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition"
                    >
                        Link
                    </button>
                )}
            </div>

            <div className="flex items-center justify-between text-sm text-slate-500 border-t border-slate-700/50 pt-4 mt-2">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-1.5">
                        <GitBranch className="w-4 h-4" />
                        <span>{repo.default_branch}</span>
                    </div>
                    {repo.updated_at && (
                        <div className="flex items-center gap-1.5 hidden sm:flex">
                            <Clock className="w-4 h-4" />
                            <span>{new Date(repo.updated_at).toLocaleDateString()}</span>
                        </div>
                    )}
                </div>

                {isLinked && (
                    <button
                        onClick={() => setShowPRs(!showPRs)}
                        className={`flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium transition ${showPRs ? 'bg-slate-700 text-white' : 'hover:bg-slate-700/50 text-slate-400 hover:text-white'
                            }`}
                    >
                        <GitPullRequest className="w-3 h-3" />
                        PRs
                        {showPRs ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                )}
            </div>

            {/* Collapsible PR Section */}
            {isLinked && showPRs && (
                <div className="mt-4 pt-4 border-t border-slate-700/50 animate-fade-in-down">
                    <PullRequestList
                        owner={repo.owner}
                        repo={repo.repo_name}
                        repoName={repo.repo_full_name}
                    />
                </div>
            )}

            {/* Inline Compare Dashboard */}
            {showCompare && (
                <BranchCompare
                    owner={repo.owner}
                    repo={repo.repo_name}
                    defaultBranch={repo.default_branch}
                    onClose={() => setShowCompare(false)}
                    mode="inline"
                    allRepos={allRepos}
                />
            )}

            {/* Create File Modal */}
            {/* Create Branch Modal */}
            {showCreateBranch && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm shadow-2xl animate-in fade-in zoom-in duration-200 overflow-hidden">
                        <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-800/50">
                            <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                <GitBranch className="w-4 h-4 text-purple-400" />
                                Create New Branch
                            </h2>
                            <button onClick={() => setShowCreateBranch(false)} className="text-slate-400 hover:text-white transition-colors">✕</button>
                        </div>
                        <form onSubmit={handleCreateBranch} className="p-6 space-y-6">
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest">Branch Name</label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setNewBranchName(generateDefaultBranchName());
                                        }}
                                        className="text-[10px] font-bold text-purple-400 hover:text-purple-300 transition-colors uppercase tracking-tight"
                                    >
                                        Auto Generate
                                    </button>
                                </div>
                                <input
                                    type="text"
                                    required
                                    autoFocus
                                    value={newBranchName}
                                    onChange={e => {
                                        setNewBranchName(e.target.value);
                                    }}
                                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-purple-500/50 transition-all font-mono text-sm"
                                    placeholder="feature/new-branch"
                                />
                                <div className="text-[10px] text-slate-500 px-1 bg-slate-800/30 py-2 rounded-lg border border-slate-700/50">
                                    Default Branch: <span className="text-slate-300 font-bold">{repo.default_branch}</span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                <button
                                    type="submit"
                                    disabled={isCreatingBranch || !newBranchName}
                                    className="w-full py-4 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl transition-all shadow-xl shadow-purple-500/20 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {isCreatingBranch && <Loader2 className="w-4 h-4 animate-spin" />}
                                    {isCreatingBranch ? 'Creating...' : 'Create Branch'}
                                </button>
                                <p className="text-[9px] text-slate-600 text-center">
                                    Your new workspace will be created instantly.
                                </p>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <CommitModal
                isOpen={showCreateFile}
                onClose={() => setShowCreateFile(false)}
                onCommit={handleCreateFile}
                title="Create New File"
                defaultMessage="feat: create new file via web UI"
                isCreatingFile={true}
                repo={repo}
            />
        </div>
    );
};

export default RepositoryCard;
