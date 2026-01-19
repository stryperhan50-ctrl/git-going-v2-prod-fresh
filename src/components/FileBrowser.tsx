import React, { useState, useEffect } from 'react';
import { GitHubService } from '../lib/github';
import { Folder, FileText, ChevronRight, ArrowLeft, Loader2, X } from 'lucide-react';

interface FileBrowserProps {
    repo: any;
    onClose: () => void;
    onPathSelect?: (path: string) => void;
}

interface FileItem {
    name: string;
    path: string;
    type: 'file' | 'dir';
    sha: string;
}

const FileBrowser: React.FC<FileBrowserProps> = ({ repo, onClose, onPathSelect }) => {
    const [currentPath, setCurrentPath] = useState('');
    const [files, setFiles] = useState<FileItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [fileContent, setFileContent] = useState<string | null>(null);
    const [viewingFile, setViewingFile] = useState<string | null>(null);

    useEffect(() => {
        loadFiles(currentPath);
    }, [currentPath]);

    const loadFiles = async (path: string) => {
        setLoading(true);
        try {
            const github = await GitHubService.create();
            const data = await github.getRepoContents(repo.owner, repo.repo_name, path);
            // Sort: folders first, then files
            const sorted = (data as any[]).sort((a, b) => {
                if (a.type === b.type) return a.name.localeCompare(b.name);
                return a.type === 'dir' ? -1 : 1;
            });
            setFiles(sorted);
        } catch (error) {
            console.error(error);
            alert('Failed to load files');
        } finally {
            setLoading(false);
        }
    };

    const handleFileClick = async (file: FileItem) => {
        if (file.type === 'dir') {
            setCurrentPath(file.path);
        } else {
            setViewingFile(file.name);
            setLoading(true);
            try {
                const github = await GitHubService.create();
                const content = await github.getFileContent(repo.owner, repo.repo_name, file.path);
                setFileContent(content);
            } catch (error) {
                console.error(error);
                alert('Failed to load file content');
            } finally {
                setLoading(false);
            }
        }
    };

    const handleBack = () => {
        if (viewingFile) {
            setViewingFile(null);
            setFileContent(null);
        } else {
            const parts = currentPath.split('/');
            parts.pop();
            setCurrentPath(parts.join('/'));
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-4xl h-[80vh] flex flex-col shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900">
                    <div className="flex items-center gap-3">
                        <div className="bg-blue-500/10 p-2 rounded-lg">
                            <Folder className="w-5 h-5 text-blue-500" />
                        </div>
                        <div>
                            <h2 className="font-bold text-white text-lg">{repo.repo_name}</h2>
                            <p className="text-slate-400 text-sm flex items-center gap-1">
                                <span className="text-blue-400">{repo.default_branch}</span>
                                <span className="text-slate-600">/</span>
                                {currentPath || 'root'}
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition p-2 hover:bg-slate-800 rounded-lg">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Toolbar */}
                {(currentPath || viewingFile) && (
                    <div className="p-2 border-b border-slate-800 bg-slate-800/50 flex items-center justify-between">
                        <button
                            onClick={handleBack}
                            className="flex items-center gap-1 text-sm text-slate-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-slate-700 transition"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back
                        </button>
                        {onPathSelect && !viewingFile && (
                            <button
                                onClick={() => onPathSelect(currentPath)}
                                className="flex items-center gap-1 text-sm text-white bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg transition"
                            >
                                Select Current Path
                            </button>
                        )}
                    </div>
                )}

                {/* Content */}
                <div className="flex-1 overflow-auto bg-slate-950/50">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500">
                            <Loader2 className="w-8 h-8 animate-spin mb-2" />
                            <p>Loading...</p>
                        </div>
                    ) : viewingFile ? (
                        <div className="p-0 h-full overflow-hidden flex flex-col">
                            <div className="bg-slate-900 border-b border-slate-800 p-2 text-xs text-slate-400 font-mono pl-4">
                                {viewingFile}
                            </div>
                            <pre className="p-4 overflow-auto text-sm font-mono text-slate-300 h-full leading-relaxed custom-scrollbar">
                                {fileContent}
                            </pre>
                        </div>
                    ) : (
                        <div className="p-2">
                            {files.length === 0 ? (
                                <div className="text-center py-10 text-slate-500">
                                    <Folder className="w-12 h-12 mx-auto mb-2 opacity-20" />
                                    Empty directory
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    {files.map((file) => (
                                        <button
                                            key={file.sha}
                                            onClick={() => handleFileClick(file)}
                                            className="w-full flex items-center gap-3 p-3 hover:bg-slate-800/50 rounded-lg text-left group transition-all border border-transparent hover:border-slate-800"
                                        >
                                            <div className={`p-2 rounded-lg ${file.type === 'dir' ? 'bg-blue-500/10 text-blue-500' : 'bg-slate-800 text-slate-400 group-hover:text-slate-300'}`}>
                                                {file.type === 'dir' ? <Folder className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                                            </div>
                                            <span className={`flex-1 ${file.type === 'dir' ? 'font-medium text-blue-100' : 'text-slate-300'}`}>
                                                {file.name}
                                            </span>
                                            {file.type === 'dir' && <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-400" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default FileBrowser;
