import * as vscode from 'vscode';

export interface SyncStatus {
    ahead: number;
    behind: number;
    isDiverged: boolean;
    statusColor: 'blue' | 'red';
    branchName: string;
}

export class GitService {
    private gitApi: any;

    constructor() {
        this.init();
    }

    private async init() {
        const extension = vscode.extensions.getExtension('vscode.git');
        if (extension) {
            const api = await extension.activate();
            this.gitApi = api.getAPI(1);
        }
    }

    private getRepository(uri: vscode.Uri) {
        if (!this.gitApi) return null;
        return this.gitApi.repositories.find((r: any) => r.rootUri.toString() === uri.toString())
            || this.gitApi.repositories[0];
    }

    public async getSyncStatus(): Promise<SyncStatus | null> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || !this.gitApi) return null;

        const repo = this.getRepository(workspaceFolders[0].uri);
        if (!repo) return null;

        const head = repo.state.HEAD;
        if (!head || !head.name || !head.upstream) {
            return {
                ahead: 0,
                behind: 0,
                isDiverged: false,
                statusColor: 'blue',
                branchName: head?.name || 'unknown'
            };
        }

        const ahead = head.ahead || 0;
        const behind = head.behind || 0;
        const isDiverged = ahead > 0 && behind > 0;

        // Red if behind or diverged, blue if in sync or only ahead
        const statusColor = (behind > 0 || isDiverged) ? 'red' : 'blue';

        return {
            ahead,
            behind,
            isDiverged,
            statusColor,
            branchName: head.name
        };
    }

    public onDidChangeState(callback: () => void): vscode.Disposable | null {
        if (!this.gitApi) return null;

        // Monitor all repositories for changes
        const disposables: vscode.Disposable[] = [];
        this.gitApi.repositories.forEach((repo: any) => {
            disposables.push(repo.state.onDidChange(callback));
        });

        // Also monitor when repositories are added/removed
        disposables.push(this.gitApi.onDidOpenRepository(() => {
            callback();
            // Re-bind to new repo
            const newRepo = this.gitApi.repositories[this.gitApi.repositories.length - 1];
            if (newRepo) disposables.push(newRepo.state.onDidChange(callback));
        }));

        return {
            dispose: () => disposables.forEach(d => d.dispose())
        };
    }
}
