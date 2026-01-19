import React, { useState } from 'react';
import { Save, X, FileText, GitCommit, Loader2, Zap, CheckCircle2, Lock, Unlock, FolderSearch } from 'lucide-react';
import FileBrowser from '../FileBrowser';

interface CommitModalProps {
    isOpen: boolean;
    onClose: () => void;
    onCommit: (message: string, filePath: string, options?: { useNewBranch?: boolean; newBranchName?: string; isPrivate?: boolean }) => Promise<void>;
    onCommitToNewRepo?: (repoData: { name: string; description: string; isPrivate: boolean }, message: string, filePath: string) => Promise<void>;
    defaultFilePath?: string;
    defaultMessage?: string;
    title?: string;
    isCreatingFile?: boolean;
    isNewRepo?: boolean;
    repo?: any;
}

export const CommitModal: React.FC<CommitModalProps> = ({
    isOpen,
    onClose,
    onCommit,
    onCommitToNewRepo,
    defaultFilePath = '',
    defaultMessage = '',
    title = 'Commit to GitHub',
    isCreatingFile = false,
    isNewRepo = false,
    repo
}) => {
    const [message, setMessage] = useState(defaultMessage);
    const [filePath, setFilePath] = useState(defaultFilePath);
    const [repoName, setRepoName] = useState('');
    const [repoDescription, setRepoDescription] = useState('');
    const [isPrivate, setIsPrivate] = useState(true); // Default to Private for security
    const [isLoading, setIsLoading] = useState(false);
    const [showFileBrowser, setShowFileBrowser] = useState(false);

    // New Branch & PR States
    const [useNewBranch, setUseNewBranch] = useState(false);
    const [newBranchName, setNewBranchName] = useState('');

    // Sync state with props when modal opens
    React.useEffect(() => {
        if (isOpen) {
            setMessage(defaultMessage);
            setFilePath(defaultFilePath);
            setNewBranchName(`gitgoing-fix-${new Date().getTime().toString().slice(-6)}`);
            setUseNewBranch(false);
            setIsPrivate(true); // Reset to Private for security
            setIsLoading(false);
        }
    }, [isOpen, defaultMessage, defaultFilePath]);

    if (!isOpen) return null;

    const handleSubmit = async () => {
        if (isNewRepo && !repoName.trim()) {
            alert('Please enter a repository name.');
            return;
        }
        if (!message.trim()) {
            alert('Please enter a commit message.');
            return;
        }
        if (!filePath.trim()) {
            alert('Please enter the target file path.');
            return;
        }
        if (useNewBranch && !newBranchName.trim()) {
            alert('Please enter a new branch name.');
            return;
        }

        setIsLoading(true);
        try {
            if (isNewRepo && onCommitToNewRepo) {
                await onCommitToNewRepo({ name: repoName, description: repoDescription, isPrivate }, message, filePath);
            } else {
                await onCommit(message, filePath, {
                    useNewBranch,
                    newBranchName: useNewBranch ? newBranchName : undefined,
                    isPrivate: isPrivate
                });
            }
            onClose();
        } catch (error) {
            console.error(error);
            alert('Operation failed. Please check the console for details.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-slate-900 border border-slate-700 p-6 rounded-xl w-full max-w-md shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        <GitCommit className="w-5 h-5 text-purple-400" />
                        {title}
                    </h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="space-y-4">
                    {isNewRepo && (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-slate-400 mb-1">
                                    New Repository Name
                                </label>
                                <input
                                    type="text"
                                    value={repoName}
                                    onChange={(e) => setRepoName(e.target.value)}
                                    placeholder="your-new-repo"
                                    className="w-full bg-slate-800 border border-slate-700 rounded-lg py-2.5 px-4 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-400 mb-1">
                                    Description (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={repoDescription}
                                    onChange={(e) => setRepoDescription(e.target.value)}
                                    placeholder="Enter a brief description for the repository."
                                    className="w-full bg-slate-800 border border-slate-700 rounded-lg py-2.5 px-4 text-sm text-white focus:outline-none focus:border-blue-500 transition-colors"
                                />
                            </div>
                            <div className="flex items-center justify-between bg-slate-800/50 border border-slate-700/50 p-4 rounded-xl gap-3">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg ${isPrivate ? 'bg-emerald-500/10' : 'bg-amber-500/10'}`}>
                                        {isPrivate ? <Lock className="w-4 h-4 text-emerald-500" /> : <Unlock className="w-4 h-4 text-amber-500" />}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-white">
                                            {isPrivate ? 'Private Repository' : 'Public Repository'}
                                        </p>
                                        <p className="text-[10px] text-slate-500">
                                            {isPrivate ? 'Only you can see this repository' : 'Anyone can see this repository'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setIsPrivate(!isPrivate)}
                                    className={`w-12 h-6 rounded-full transition-all relative shadow-inner ${isPrivate ? 'bg-emerald-600' : 'bg-slate-700'}`}
                                >
                                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-md ${isPrivate ? 'left-7' : 'left-1'}`} />
                                </button>
                            </div>
                            <div className="h-px bg-slate-800 my-2" />
                        </>
                    )}

                    {!isNewRepo && (
                        <div className="bg-blue-600/10 border border-blue-500/20 p-4 rounded-xl space-y-3">
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setUseNewBranch(!useNewBranch)}
                                    className={`w-10 h-5 rounded-full transition-colors relative ${useNewBranch ? 'bg-blue-600' : 'bg-slate-700'}`}
                                >
                                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-transform ${useNewBranch ? 'left-5' : 'left-0.5'}`} />
                                </button>
                                <span className="text-sm text-slate-200 font-bold">
                                    Commit to new branch & create PR (Recommended)
                                </span>
                            </div>
                            {useNewBranch && (
                                <div className="space-y-1 animate-fade-in">
                                    <label className="block text-[10px] uppercase tracking-widest font-black text-blue-400">
                                        New Branch Name
                                    </label>
                                    <input
                                        type="text"
                                        value={newBranchName}
                                        onChange={(e) => setNewBranchName(e.target.value)}
                                        className="w-full bg-slate-900/50 border border-blue-500/30 rounded-lg py-2 px-3 text-xs text-blue-100 focus:outline-none focus:border-blue-400 font-mono"
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* Repository Visibility Toggle (Available for all modes) */}
                    {!isNewRepo && (
                        <div className="flex items-center justify-between bg-slate-800/30 border border-slate-700/30 p-4 rounded-xl gap-3">
                            <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${isPrivate ? 'bg-emerald-500/10' : 'bg-amber-500/10'}`}>
                                    {isPrivate ? <Lock className="w-4 h-4 text-emerald-500" /> : <Unlock className="w-4 h-4 text-amber-500" />}
                                </div>
                                <div>
                                    <p className="text-[11px] font-bold text-slate-300">
                                        Repository Visibility {isPrivate ? '(Private)' : '(Public)'}
                                    </p>
                                    <p className="text-[9px] text-slate-500">
                                        {isPrivate ? 'Set to private (visible only to you)' : 'Set to public (visible to everyone)'}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsPrivate(!isPrivate)}
                                className={`w-10 h-5 rounded-full transition-all relative ${isPrivate ? 'bg-emerald-600' : 'bg-slate-700'}`}
                            >
                                <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${isPrivate ? 'left-5' : 'left-1'}`} />
                            </button>
                        </div>
                    )}

                    {/* Smart Path Info Box */}
                    {defaultFilePath && !isNewRepo && (
                        <div className="bg-emerald-500/5 border border-emerald-500/20 p-4 rounded-xl flex items-start gap-3 animate-fade-in">
                            <div className="bg-emerald-500/20 p-1.5 rounded-lg mt-0.5">
                                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                            </div>
                            <div className="text-xs leading-relaxed">
                                <p className="text-emerald-400 font-bold mb-1">Smart Path Auto-Detection Complete</p>
                                <p className="text-slate-400">
                                    Analyzed the uploaded file and automatically identified the target path in the GitHub repository as <strong className="text-slate-200">`{defaultFilePath}`</strong>. No further input needed.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Smart Path Info Box for New Repository */}
                    {defaultFilePath && isNewRepo && (
                        <div className="bg-blue-500/5 border border-blue-500/20 p-4 rounded-xl flex items-start gap-3 animate-fade-in">
                            <div className="bg-blue-500/20 p-1.5 rounded-lg mt-0.5">
                                <Zap className="w-3.5 h-3.5 text-blue-400" />
                            </div>
                            <div className="text-xs leading-relaxed">
                                <p className="text-blue-400 font-bold mb-1">Suggested File Path</p>
                                <p className="text-slate-400">
                                    We've suggested an initial file path <strong className="text-slate-200">`{defaultFilePath}`</strong> based on your project name. Feel free to modify it.
                                </p>
                            </div>
                        </div>
                    )}

                    <div>
                        <div className="flex justify-between items-center mb-1">
                            <label className="block text-sm font-medium text-slate-400">
                                {defaultFilePath && !isNewRepo ? 'Target Path (Confirmed)' : 'Target File Path'}
                            </label>
                            {isCreatingFile && repo && (
                                <button onClick={() => setShowFileBrowser(true)} className="text-xs text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1">
                                    <FolderSearch className="w-3 h-3" />
                                    Browse
                                </button>
                            )}
                        </div>
                        <div className="relative group">
                            <FileText className={`absolute left-3 top-3 w-4 h-4 ${defaultFilePath && !isNewRepo ? 'text-emerald-500' : defaultFilePath && isNewRepo ? 'text-blue-500' : 'text-slate-500'}`} />
                            <input
                                type="text"
                                value={filePath}
                                onChange={(e) => setFilePath(e.target.value)}
                                placeholder="Path to reflect changes (e.g., src/App.tsx)"
                                className={`w-full border rounded-lg py-2.5 pl-10 pr-4 text-sm transition-all ${defaultFilePath && !isNewRepo
                                    ? 'bg-slate-900/50 border-emerald-500/20 text-slate-400 cursor-not-allowed group-hover:border-emerald-500/40'
                                    : 'bg-slate-800 border-slate-700 text-white focus:outline-none focus:border-purple-500'
                                    }`}
                                disabled={!isCreatingFile && !!defaultFilePath && !isNewRepo}
                            />
                            {defaultFilePath && !isNewRepo && !isCreatingFile && (
                                <div className="absolute right-3 top-2.5">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                </div>
                            )}
                            {defaultFilePath && isNewRepo && (
                                <div className="absolute right-3 top-2.5">
                                    <Zap className="w-4 h-4 text-blue-500" />
                                </div>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-400 mb-1">
                            Commit Message
                        </label>
                        <textarea
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder={isCreatingFile ? "Enter message for new file creation" : "Architecture optimization & bug fix"}
                            className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-purple-500 min-h-[100px] resize-none"
                        />
                    </div>
                </div>

                <div className="flex justify-end gap-3 mt-6">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 text-slate-400 hover:text-white transition font-medium"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={isLoading || !message.trim() || !filePath.trim()}
                        className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2 rounded-lg font-bold transition flex items-center gap-2 shadow-lg shadow-purple-900/20"
                    >
                        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        {isCreatingFile ? 'Create File' : useNewBranch ? 'Commit & Create PR' : 'Commit Directly'}
                    </button>
                </div>
            </div>
            {showFileBrowser && repo && (
                <FileBrowser
                    repo={repo}
                    onClose={() => setShowFileBrowser(false)}
                    onPathSelect={(selectedPath) => {
                        setFilePath(selectedPath ? `${selectedPath}/` : '');
                        setShowFileBrowser(false);
                    }}
                />
            )}
        </div>
    );
};

