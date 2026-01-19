import React, { useEffect, useState } from 'react';
import { GitPullRequest, AlertTriangle, Loader2, GitMerge } from 'lucide-react';
import { GitHubService } from '../../lib/github';
import { supabase } from '../../lib/supabase';
import { useNavigate } from 'react-router-dom';

interface PullRequestListProps {
    owner: string;
    repo: string;
    repoName: string;
}

interface PullRequest {
    id: number;
    number: number;
    title: string;
    user: {
        login: string;
        avatar_url: string;
    };
    created_at: string;
    html_url: string;
    head: {
        ref: string; // Branch name
    };
}

const PullRequestList: React.FC<PullRequestListProps> = ({ owner, repo, repoName }) => {
    const [prs, setPrs] = useState<PullRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        const fetchPRs = async () => {
            setLoading(true);
            try {
                const github = await GitHubService.create();
                const data = await github.getPullRequests(owner, repo);
                setPrs(data as PullRequest[]);
            } catch (err: any) {
                console.error(err);
                setError('Failed to fetch Pull Request list.');
            } finally {
                setLoading(false);
            }
        };

        fetchPRs();
    }, [owner, repo]);

    const handleFix = async (pr: PullRequest) => {
        if (!supabase) {
            alert('Supabase client is not initialized.');
            return;
        }

        // 1. Log notification (Start analysis)
        try {
            const { error } = await supabase.from('notifications').insert({
                user_id: (await supabase.auth.getUser()).data.user?.id,
                type: 'info',
                message: `Starting analysis for PR #${pr.number}: ${pr.title}`,
                data: {
                    repo: repoName,
                    branch: pr.head.ref,
                    pr_number: pr.number
                }
            });
            if (error) console.error('Failed to log notification', error);

            // 2. Navigate to Architect Mode with branch context
            navigate('/architect', {
                state: {
                    repoName: repoName,
                    branch: pr.head.ref, // Pass the PR branch
                    prNumber: pr.number
                }
            });

        } catch (e) {
            console.error(e);
            alert('Failed to start analysis.');
        }
    };

    if (loading) return <div className="p-4 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-500" /></div>;
    if (error) return <div className="p-4 text-red-400 text-sm">{error}</div>;
    if (prs.length === 0) return <div className="p-4 text-slate-500 text-sm">No open Pull Requests found.</div>;

    return (
        <div className="bg-slate-900/50 rounded-lg border border-slate-700/50 overflow-hidden">
            <div className="px-4 py-2 bg-slate-800/50 border-b border-slate-700/50 flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                    <GitPullRequest className="w-3 h-3" />
                    Active Pull Requests
                </h4>
                <span className="text-xs text-slate-500">{prs.length} open</span>
            </div>
            <div className="divide-y divide-slate-700/50">
                {prs.map(pr => (
                    <div key={pr.id} className="p-4 hover:bg-slate-800/30 transition group">
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="text-slate-500 text-xs font-mono">#{pr.number}</span>
                                    <h5 className="text-sm font-medium text-white truncate" title={pr.title}>{pr.title}</h5>
                                </div>
                                <div className="flex items-center gap-2 text-xs text-slate-400">
                                    <img src={pr.user.avatar_url} alt={pr.user.login} className="w-4 h-4 rounded-full" />
                                    <span>{pr.user.login}</span>
                                    <span>•</span>
                                    <span className="flex items-center gap-1 font-mono text-blue-300 bg-blue-500/10 px-1.5 py-0.5 rounded">
                                        <GitMerge className="w-3 h-3" />
                                        {pr.head.ref}
                                    </span>
                                </div>
                            </div>
                            <button
                                onClick={() => handleFix(pr)}
                                className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition shadow-lg shadow-purple-900/20 opacity-0 group-hover:opacity-100 translate-x-2 group-hover:translate-x-0 transform duration-200"
                            >
                                <AlertTriangle className="w-3 h-3" />
                                Fix Issues
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default PullRequestList;
