import React, { useEffect, useState } from 'react';
import { GitBranch, ArrowRight, FileDiff, AlertCircle, CheckCircle, Loader2, X, GitMerge } from 'lucide-react';
import { GitHubService } from '../../lib/github';

interface BranchCompareProps {
    owner: string;
    repo: string;
    defaultBranch: string;
    onClose: () => void;
    mode?: 'modal' | 'inline';
    allRepos?: any[]; // Added to support cross-repo sync
}

interface Branch {
    name: string;
    commit: {
        sha: string;
    };
}

interface ComparisonResult {
    status: string;
    ahead_by: number;
    behind_by: number;
    total_commits: number;
    commits: any[];
    files: {
        filename: string;
        status: string; // added, modified, removed
        additions: number;
        deletions: number;
    }[];
}

const ProgressBar = ({ ahead, behind }: { ahead: number, behind: number }) => {
    const total = ahead + behind;
    if (total === 0) return (
        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-2 relative">
            <div className="absolute inset-0 bg-green-500/20" />
        </div>
    );

    const aheadWidth = (ahead / total) * 100;
    const behindWidth = (behind / total) * 100;

    return (
        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-2 flex gap-0.5">
            <div
                className="h-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)] transition-all duration-500"
                style={{ width: `${aheadWidth}%` }}
            />
            <div
                className="h-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)] transition-all duration-500"
                style={{ width: `${behindWidth}%` }}
            />
        </div>
    );
};

const BranchCompare: React.FC<BranchCompareProps> = ({ owner, repo, defaultBranch, onClose, mode = 'modal', allRepos = [] }) => {
    const [branches, setBranches] = useState<Branch[]>([]);
    const [targetRepoId, setTargetRepoId] = useState(''); // Selected target repo ID
    const [targetBranches, setTargetBranches] = useState<Branch[]>([]); // Branches of the target repo

    const [baseBranch, setBaseBranch] = useState(defaultBranch);
    const [headBranch, setHeadBranch] = useState('');
    const [comparison, setComparison] = useState<ComparisonResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingBranches, setLoadingBranches] = useState(true);
    const [loadingTargetBranches, setLoadingTargetBranches] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [merging, setMerging] = useState(false);
    const [viewerFile, setViewerFile] = useState<any | null>(null);

    // Initial branches for the current repo
    useEffect(() => {
        const fetchBranches = async () => {
            try {
                const github = await GitHubService.create();
                const data = await github.getBranches(owner, repo);
                setBranches(data);
                // Set initial head to something other than base if possible
                const other = data.find((b: Branch) => b.name !== defaultBranch);
                if (other) setHeadBranch(other.name);
                else if (data.length > 0) setHeadBranch(data[0].name);
            } catch (err) {
                console.error(err);
                setError('Failed to fetch branch list.');
            } finally {
                setLoadingBranches(false);
            }
        };
        fetchBranches();
    }, [owner, repo, defaultBranch]);

    // Handle target repository selection
    useEffect(() => {
        if (!targetRepoId) {
            setTargetBranches([]);
            return;
        }

        const fetchTargetBranches = async () => {
            setLoadingTargetBranches(true);
            try {
                const targetRepo = allRepos.find(r => r.id === targetRepoId);
                if (!targetRepo) return;

                const github = await GitHubService.create();
                const data = await github.getBranches(targetRepo.owner, targetRepo.repo_name || targetRepo.name);
                setTargetBranches(data);

                // If the selected target branch is not in the new list, update it
                if (data.length > 0 && !data.find(b => b.name === headBranch)) {
                    setHeadBranch(data[0].name);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoadingTargetBranches(false);
            }
        };

        fetchTargetBranches();
    }, [targetRepoId, allRepos]);

    const compare = async () => {
        if (!baseBranch || !headBranch) return;
        setLoading(true);
        setError(null);
        setComparison(null);
        try {
            const github = await GitHubService.create();

            let headRef = headBranch;
            const targetRepo = allRepos.find(r => r.id === targetRepoId);

            // If cross-repository comparison
            if (targetRepo && (targetRepo.owner !== owner || (targetRepo.repo_name || targetRepo.name) !== repo)) {
                // Formatting head as 'owner:branch' for cross-repo compare
                headRef = `${targetRepo.owner}:${headBranch}`;
            }

            const data = await github.compareBranches(owner, repo, baseBranch, headRef);
            // Ensure files property exists and is an array or default to empty
            const safeData = {
                ...data,
                files: data.files || []
            };
            setComparison(safeData as unknown as ComparisonResult);
        } catch (err) {
            console.error(err);
            setError('Branch comparison failed. Please check if the repositories share a common history.');
        } finally {
            setLoading(false);
        }
    };

    const handleMerge = async () => {
        if (!confirm(`Are you sure you want to merge '${headBranch}' into '${baseBranch}'?`)) return;

        setMerging(true);
        try {
            const github = await GitHubService.create();
            // Note: mergeBranches across repos might require a PR instead of a direct merge call
            // But if permissions allow (e.g., owner of both), we try standard merge.
            await github.mergeBranches(owner, repo, baseBranch, headBranch, `Merge: '${headBranch}' -> '${baseBranch}'`);
            alert('Merge complete!');
            onClose();
        } catch (err: any) {
            console.error(err);
            alert('Merge failed: ' + (err.message || 'Unknown error'));
        } finally {
            setMerging(false);
        }
    }

    // Auto-compare logic
    useEffect(() => {
        // If same branch in same repo, set status identical immediately
        if (!targetRepoId && baseBranch === headBranch) {
            setComparison({
                status: 'identical',
                ahead_by: 0,
                behind_by: 0,
                total_commits: 0,
                commits: [],
                files: []
            });
            return;
        }

        if (baseBranch && headBranch) {
            compare();
        }
    }, [baseBranch, headBranch, targetRepoId]);

    if (mode === 'inline') {
        return (
            <div className="bg-slate-900/50 border-t border-slate-700/50 flex flex-col animate-fade-in-down rounded-b-lg overflow-hidden">
                {/* Inline Header */}
                <div className="p-4 bg-slate-800/30 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2">
                        <GitBranch className="w-4 h-4" />
                        Branch Compare & Merge
                    </h3>
                    <button onClick={onClose} className="text-slate-500 hover:text-white">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Inline Controls */}
                <div className="p-4 border-b border-white/5">
                    <div className="flex flex-col gap-3">
                        {/* Target Repo Selection */}
                        <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase font-black text-slate-500 tracking-widest pl-1">Target Repository</label>
                            <select
                                className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 focus:border-blue-500 text-xs text-slate-300"
                                value={targetRepoId}
                                onChange={(e) => setTargetRepoId(e.target.value)}
                            >
                                <option value="">This Repository ({repo})</option>
                                {allRepos.filter(r => r.repo_name !== repo).map(r => (
                                    <option key={r.id} value={r.id}>{r.repo_full_name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2 text-sm w-full">
                            <div className="flex-1">
                                <label className="text-[10px] uppercase font-bold text-slate-600 mb-1 block">Base</label>
                                <select
                                    className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 focus:border-blue-500 text-xs"
                                    value={baseBranch}
                                    onChange={(e) => setBaseBranch(e.target.value)}
                                    disabled={loadingBranches}
                                >
                                    {branches.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                                </select>
                            </div>
                            <span className="text-slate-500 mt-4">←</span>
                            <div className="flex-1">
                                <label className="text-[10px] uppercase font-bold text-slate-600 mb-1 block">Compare</label>
                                <select
                                    className="w-full bg-black/30 border border-white/10 rounded px-2 py-1.5 focus:border-blue-500 text-xs"
                                    value={headBranch}
                                    onChange={(e) => setHeadBranch(e.target.value)}
                                    disabled={loadingBranches || loadingTargetBranches}
                                >
                                    {(targetRepoId ? targetBranches : branches).map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                                </select>
                            </div>
                        </div>

                        {loading && <div className="text-xs text-blue-400 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Analyzing Progress...</div>}

                        {!loading && comparison && (
                            <div className="space-y-3">
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between text-xs font-bold">
                                        <span className={`${comparison.status === 'ahead' ? 'text-blue-400' : comparison.status === 'behind' ? 'text-red-400' : 'text-slate-400'}`}>
                                            {comparison.status === 'identical' ? 'Fully Synced' : comparison.status === 'ahead' ? 'Ahead' : comparison.status === 'behind' ? 'Behind' : 'Diverged'}
                                        </span>
                                        <span className="text-slate-500">
                                            <span className="text-blue-400">+{comparison.ahead_by}</span> / <span className="text-red-400">-{comparison.behind_by}</span>
                                        </span>
                                    </div>
                                    <ProgressBar ahead={comparison.ahead_by} behind={comparison.behind_by} />
                                    <div className="text-[10px] text-slate-500 mt-1">
                                        {comparison.files?.length || 0} files affected across repositories
                                    </div>
                                </div>

                                {comparison.status !== 'identical' && (
                                    <button
                                        onClick={handleMerge}
                                        disabled={merging}
                                        className="w-full flex items-center justify-center gap-2 bg-green-600/20 hover:bg-green-600 text-green-400 hover:text-white px-3 py-1.5 rounded text-xs font-bold transition border border-green-500/30"
                                    >
                                        {merging ? <Loader2 className="w-3 h-3 animate-spin" /> : <GitMerge className="w-3 h-3" />}
                                        Merge & Sync
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className={`bg-slate-900 border border-slate-700 rounded-xl w-full ${viewerFile ? 'max-w-6xl' : 'max-w-4xl'} max-h-[85vh] flex flex-col shadow-2xl transition-all`}>
                {/* Header */}
                <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-800/50 rounded-t-xl">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-500/10 rounded-lg">
                            <GitBranch className="w-5 h-5 text-purple-400" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-white">Cross-Repository Analysis</h2>
                            <p className="text-xs text-slate-400 font-mono">Comparing state across your Soul-nest network</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Controls */}
                <div className="p-6 border-b border-slate-800 bg-slate-900 sticky top-0 z-10">
                    <div className="flex flex-col gap-6">
                        {/* Target Selection Row */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-black text-slate-500 mb-2 uppercase tracking-widest">Base Repository</label>
                                <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-sm text-white">
                                    {owner}/{repo} (current)
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-black text-slate-500 mb-2 uppercase tracking-widest">Target Repository</label>
                                <select
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-blue-500"
                                    value={targetRepoId}
                                    onChange={(e) => setTargetRepoId(e.target.value)}
                                >
                                    <option value="">This Repository</option>
                                    {allRepos.filter(r => r.repo_name !== repo).map(r => (
                                        <option key={r.id} value={r.id}>{r.repo_full_name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col md:flex-row items-center gap-4 justify-between pt-4 border-t border-slate-800/50">
                            <div className="flex items-center gap-4 w-full md:w-auto">
                                <div className="flex-1 md:flex-none">
                                    <label className="block text-xs text-slate-500 mb-1 ml-1 uppercase font-bold tracking-wider">Base Branch</label>
                                    <select
                                        className="w-full md:w-48 bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                                        value={baseBranch}
                                        onChange={(e) => setBaseBranch(e.target.value)}
                                        disabled={loadingBranches}
                                    >
                                        {branches.map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                                    </select>
                                </div>

                                <ArrowRight className="w-5 h-5 text-slate-600 mt-5 hidden md:block" />

                                <div className="flex-1 md:flex-none">
                                    <label className="block text-xs text-slate-500 mb-1 ml-1 uppercase font-bold tracking-wider">Target Branch</label>
                                    <select
                                        className="w-full md:w-48 bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                                        value={headBranch}
                                        onChange={(e) => setHeadBranch(e.target.value)}
                                        disabled={loadingBranches || loadingTargetBranches}
                                    >
                                        {(targetRepoId ? targetBranches : branches).map(b => <option key={b.name} value={b.name}>{b.name}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                {loading && (
                                    <div className="flex items-center gap-2 text-blue-400">
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span className="text-sm font-bold uppercase tracking-tighter">Analyzing...</span>
                                    </div>
                                )}

                                {!loading && comparison && (
                                    <button
                                        onClick={handleMerge}
                                        disabled={merging || comparison.status === 'identical'}
                                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-8 py-2.5 rounded-xl font-black transition shadow-xl shadow-blue-500/20 uppercase tracking-widest text-xs"
                                    >
                                        {merging ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitMerge className="w-4 h-4" />}
                                        Merge & Sync
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-hidden flex">
                    {/* List Panel */}
                    <div className={`flex-1 overflow-y-auto p-6 bg-slate-900 ${viewerFile ? 'hidden md:block md:w-1/3 md:border-r border-slate-800' : 'w-full'}`}>
                        {error && (
                            <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-lg flex items-center gap-2 mb-6">
                                <AlertCircle className="w-5 h-5" />
                                {error}
                            </div>
                        )}

                        {!loading && comparison && (
                            <div className="space-y-6">
                                {/* Visual Progress Summary */}
                                <div className="bg-slate-800/30 border border-slate-700 rounded-2xl p-6">
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Progress Visualization</h3>
                                        <span className="text-xs font-mono text-slate-500">
                                            {comparison.ahead_by} Ahead / {comparison.behind_by} Behind
                                        </span>
                                    </div>
                                    <ProgressBar ahead={comparison.ahead_by} behind={comparison.behind_by} />
                                    <p className="text-[11px] text-slate-500 mt-4 leading-relaxed">
                                        This visualization represents the delta between the base and target repositories.
                                        Blue indicates new features in the target branch, red indicates missing commits in the target relative to base.
                                    </p>
                                </div>

                                {/* Stats */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 flex flex-col items-center justify-center">
                                        <span className="text-sm text-slate-400 mb-1">Analysis Status</span>
                                        <div className="flex items-center gap-2">
                                            {comparison.status === 'identical' && <CheckCircle className="w-5 h-5 text-green-500" />}
                                            {comparison.status === 'ahead' && <ArrowRight className="w-5 h-5 text-blue-500" />}
                                            {comparison.status === 'diverged' && <AlertCircle className="w-5 h-5 text-orange-500" />}
                                            <span className="font-bold text-white capitalize">
                                                {comparison.status === 'identical' ? 'Identical' :
                                                    comparison.status === 'ahead' ? 'Ahead' :
                                                        comparison.status === 'behind' ? 'Behind' :
                                                            comparison.status === 'diverged' ? 'Diverged' : comparison.status}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 flex flex-col items-center justify-center">
                                        <span className="text-sm text-slate-400 mb-1">Commit Difference</span>
                                        <div className="text-sm font-mono text-white">
                                            <span className="text-green-400">+{comparison.ahead_by}</span> / <span className="text-red-400">-{comparison.behind_by}</span>
                                        </div>
                                    </div>
                                    <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4 flex flex-col items-center justify-center">
                                        <span className="text-sm text-slate-400 mb-1">Files Changed</span>
                                        <span className="font-bold text-white">{comparison.files?.length || 0}</span>
                                    </div>
                                </div>
                                {/* File Changes */}
                                {comparison.files && comparison.files.length > 0 && (
                                    <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg overflow-hidden">
                                        <div className="px-4 py-3 bg-slate-800/80 border-b border-slate-700/50 flex items-center gap-2">
                                            <FileDiff className="w-4 h-4 text-slate-400" />
                                            <h3 className="font-semibold text-white">File Changes</h3>
                                        </div>
                                        <div className="divide-y divide-slate-700/50">
                                            {comparison.files.map((file: any) => (
                                                <div
                                                    key={file.filename}
                                                    onClick={() => setViewerFile(file)}
                                                    className={`px-4 py-3 flex items-center justify-between hover:bg-slate-800/50 transition cursor-pointer ${viewerFile?.filename === file.filename ? 'bg-blue-500/10' : ''}`}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <span className={`text-[10px] px-1.5 py-0.5 rounded uppercase font-bold ${file.status === 'added' ? 'bg-green-500/20 text-green-400' :
                                                            file.status === 'removed' ? 'bg-red-500/20 text-red-400' :
                                                                file.status === 'renamed' ? 'bg-blue-500/20 text-blue-400' :
                                                                    'bg-yellow-500/20 text-yellow-400'
                                                            }`}>
                                                            {file.status === 'added' ? 'Added' :
                                                                file.status === 'removed' ? 'Removed' :
                                                                    file.status === 'modified' ? 'Modified' :
                                                                        file.status === 'renamed' ? 'Renamed' : file.status}
                                                        </span>
                                                        <span className="text-sm font-mono text-slate-300 truncate max-w-[200px]" title={file.filename}>{file.filename}</span>
                                                    </div>
                                                    <div className="text-xs font-mono text-slate-500 flex items-center gap-2">
                                                        <span className="text-green-400">+{file.additions}</span>
                                                        <span className="text-red-400">-{file.deletions}</span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Comparison Result Empty */}
                                {comparison.files?.length === 0 && comparison.status === 'identical' && (
                                    <div className="text-center py-10">
                                        <CheckCircle className="w-12 h-12 text-green-500/20 mx-auto mb-3" />
                                        <p className="text-slate-400">The two branches are identical.</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {!loading && !comparison && !error && (
                            <div className="text-center py-20 text-slate-500">
                                Please select branches to compare.
                            </div>
                        )}
                    </div>

                    {/* Diff Viewer Panel */}
                    {viewerFile && (
                        <div className="flex-1 bg-black/50 p-6 overflow-hidden flex flex-col animate-fade-in border-l border-slate-700">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-lg font-mono text-white break-all">{viewerFile.filename}</h3>
                                    <p className="text-xs text-slate-400 mt-1">
                                        <span className="text-green-400">+{viewerFile.additions} additions</span>, <span className="text-red-400">-{viewerFile.deletions} deletions</span>
                                    </p>
                                </div>
                                <button onClick={() => setViewerFile(null)} className="text-slate-400 hover:text-white">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="flex-1 overflow-auto bg-black border border-slate-700 rounded-lg p-4 font-mono text-xs text-slate-300 whitespace-pre">
                                {viewerFile.patch || "Patch info unavailable or binary file."}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default BranchCompare;
