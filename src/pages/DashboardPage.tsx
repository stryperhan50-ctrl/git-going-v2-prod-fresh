import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitHubService } from '../lib/github';
import { supabase } from '../lib/supabase';
import {
    LayoutDashboard,
    GitBranch,
    History,
    Plus,
    Github as GithubIcon,
    Users,
    Star,
    ExternalLink,
    Loader2,
    LogOut,
    ArrowRight
} from 'lucide-react';

const DashboardPage = () => {
    const [stats, setStats] = useState<any>(null);
    const [activity, setActivity] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const loadDashboardData = async () => {
            try {
                const github = await GitHubService.create();
                const [userStats, userActivity] = await Promise.all([
                    github.getUserStats(),
                    github.getUserActivity()
                ]);
                setStats(userStats);
                setActivity(userActivity);
            } catch (err) {
                console.error('Failed to load dashboard data:', err);
                // If token is missing, redirect to login
                if ((err as Error).message === 'GITHUB_TOKEN_MISSING') {
                    navigate('/connect-github');
                }
            } finally {
                setLoading(false);
            }
        };

        loadDashboardData();
    }, [navigate]);

    const handleLogout = async () => {
        if (supabase) {
            await supabase.auth.signOut();
        }
        navigate('/login');
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#020617] flex items-center justify-center">
                <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#020617] text-slate-200 p-6 md:p-10">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
                    <div className="flex items-center gap-5">
                        <div className="relative">
                            <img
                                src={stats?.avatar_url}
                                alt="Avatar"
                                className="w-16 h-16 rounded-2xl border-2 border-blue-500/30 shadow-lg shadow-blue-500/10"
                            />
                            <div className="absolute -bottom-1 -right-1 bg-blue-600 p-1 rounded-lg border-2 border-[#020617]">
                                <GithubIcon className="w-3 h-3 text-white" />
                            </div>
                        </div>
                        <div>
                            <h1 className="text-3xl font-black text-white tracking-tight">Welcome back, {stats?.login || 'User'}</h1>
                            <p className="text-slate-400 font-medium">Monitoring your repositories in real-time.</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => navigate('/repositories')}
                            className="flex items-center gap-2 bg-slate-800/50 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl transition-all border border-slate-700/50 font-bold text-sm"
                        >
                            <LayoutDashboard className="w-4 h-4" />
                            Manage Repositories
                        </button>
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-2 bg-red-900/10 hover:bg-red-900/20 text-red-400 px-5 py-2.5 rounded-xl transition-all border border-red-500/10 font-bold text-sm"
                        >
                            <LogOut className="w-4 h-4" />
                            Logout
                        </button>
                    </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
                    {[
                        { label: "Active Projects", value: stats?.linked_count, icon: GitBranch, color: 'blue' },
                        { label: "Public Repos", value: stats?.public_repos, icon: GithubIcon, color: 'indigo' },
                        { label: "Followers", value: stats?.followers, icon: Users, color: 'emerald' },
                        { label: "Stars", value: stats?.following, icon: Star, color: 'amber' }
                    ].map((stat, i) => (
                        <div key={i} className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl hover:border-slate-700 transition-all group overflow-hidden relative">
                            <div className={`absolute top-0 right-0 w-24 h-24 bg-${stat.color}-500/5 blur-3xl -mr-12 -mt-12 group-hover:bg-${stat.color}-500/10 transition-all`} />
                            <div className={`p-3 bg-${stat.color}-500/10 rounded-2xl w-fit mb-4`}>
                                <stat.icon className={`w-6 h-6 text-${stat.color}-400`} />
                            </div>
                            <div className="text-3xl font-black text-white mb-1">{stat.value}</div>
                            <div className="text-slate-500 font-bold text-sm uppercase tracking-wider">{stat.label}</div>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                    {/* Activity Timeline */}
                    <div className="lg:col-span-2">
                        <div className="flex items-center gap-3 mb-6">
                            <History className="w-6 h-6 text-blue-400" />
                            <h2 className="text-xl font-bold text-white">Recent Activity</h2>
                        </div>

                        <div className="space-y-4">
                            {activity.map((event: any, i: number) => (
                                <div key={i} className="bg-slate-900/30 border border-slate-800/50 p-5 rounded-2xl flex items-start gap-5 hover:bg-slate-900/50 transition-all relative overflow-hidden group">
                                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500/30 opacity-0 group-hover:opacity-100 transition-all" />
                                    <div className="bg-slate-800 p-2.5 rounded-xl mt-1">
                                        <GithubIcon className="w-4 h-4 text-slate-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-sm font-bold text-blue-400 uppercase tracking-wide">{event.type.replace('Event', '')}</span>
                                            <span className="text-xs text-slate-500 font-medium">{new Date(event.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                                        </div>
                                        <div className="text-white font-bold truncate mb-1">
                                            {event.repo.name}
                                        </div>
                                        <p className="text-slate-400 text-sm leading-relaxed">
                                            {event.type === 'PushEvent' ? `Pushed to ${event.payload.ref.split('/').pop()} (${event.payload.size} commits)` :
                                                event.type === 'CreateEvent' ? `Created ${event.payload.ref_type} ${event.payload.ref || event.repo.name}` :
                                                    event.type === 'WatchEvent' ? 'Starred this repository' :
                                                        'Interacted with repository'}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Side Sidebar / Quick Actions */}
                    <div className="space-y-8">
                        <div>
                            <h2 className="text-xl font-bold text-white mb-6">Quick Actions</h2>
                            <div className="space-y-4">
                                <button
                                    onClick={() => navigate('/repositories')}
                                    className="w-full flex items-center justify-between p-5 bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-2xl hover:scale-[1.02] transition-all shadow-xl shadow-blue-500/20 active:scale-95 group"
                                >
                                    <div className="flex items-center gap-4">
                                        <Plus className="w-6 h-6" />
                                        <div className="text-left">
                                            <div className="font-bold">New Repository</div>
                                            <div className="text-xs text-white/70">Create and configure a new detailed plan</div>
                                        </div>
                                    </div>
                                    <ArrowRight className="w-5 h-5 opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all" />
                                </button>

                                <button
                                    onClick={() => window.open(`https://github.com/${stats?.login || 'stryperhan50-ctrl'}`, '_blank')}
                                    className="w-full flex items-center justify-between p-5 bg-slate-900 border border-slate-800 text-slate-200 rounded-2xl hover:border-slate-700 transition-all group"
                                >
                                    <div className="flex items-center gap-4">
                                        <ExternalLink className="w-6 h-6 text-slate-500" />
                                        <div className="text-left">
                                            <div className="font-bold">View Profile</div>
                                            <div className="text-xs text-slate-500">Check stats on GitHub</div>
                                        </div>
                                    </div>
                                </button>
                            </div>
                        </div>

                        <div className="bg-blue-600/5 border border-blue-500/10 p-6 rounded-[2rem] relative overflow-hidden">
                            <div className="absolute -top-10 -right-10 w-32 h-32 bg-blue-500/10 blur-3xl rounded-full" />
                            <h3 className="text-blue-400 font-bold mb-3 flex items-center gap-2">
                                <Star className="w-4 h-4 fill-blue-400" />
                                Architect Status
                            </h3>
                            <p className="text-slate-400 text-sm leading-relaxed mb-5">
                                You have access to advanced design patterns and conflict resolution strategies.
                            </p>
                            <button className="text-xs font-black text-white hover:text-blue-400 transition-colors uppercase tracking-widest">
                                VIEW DOCS
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DashboardPage;
