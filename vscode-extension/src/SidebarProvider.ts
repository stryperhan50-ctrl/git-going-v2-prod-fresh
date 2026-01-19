import * as vscode from 'vscode';
import { AuthManager } from './services/auth';
import { getSupabase } from './services/supabase';

// Helper interface since we can't import Issue easily without circular refs if careful, 
// but actually we can import it.
import { Issue } from './lib/architectEngine';
import { AntiGravityService } from './services/antigravity';
import { GitService, SyncStatus } from './services/git';

export class SidebarProvider implements vscode.WebviewViewProvider {
    _view?: vscode.WebviewView;
    private _latestIssues: Issue[] = [];
    private _authStatus: string | null = null;
    private _cachedRepos: any[] | null = null;
    private _lastRepoFetch: number = 0;
    private _hubInsight: { message: string, score: number } | null = null;
    private _syncStatus: SyncStatus | null = null;
    private _repairReport: {
        title: string;
        fixed: string[];
        skipped: { item: string; reason: string }[];
        manual: string[];
    } | null = null;
    private _dbIntegrityReport: {
        tables: string[];
        types: string[];
        status: string;
        issues?: any[];
    } | null = null;
    private _isAnalyzing: boolean = false;
    private _isCheckingDb: boolean = false;

    constructor(
        private readonly _extensionUri: vscode.Uri,
        private readonly _authManager: AuthManager,
        private readonly _context: vscode.ExtensionContext,
        private readonly _gitService: GitService
    ) { }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri],
        };

        this._updateHtml(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async (data) => {
            switch (data.type) {
                case 'onLogin':
                    vscode.commands.executeCommand('git-going.login');
                    break;
                case 'onSetLoginUrl':
                    vscode.commands.executeCommand('git-going.setLoginUrl');
                    break;
                case 'onSelectRepo':
                    vscode.commands.executeCommand('git-going.selectRepo', data.value);
                    break;
                case 'onFixAll':
                    vscode.commands.executeCommand('git-going.fixAllIssues');
                    break;
                case 'onSynthesizeArchitecture':
                    vscode.commands.executeCommand('git-going.synthesizeArchitecture');
                    break;
                case 'onFixAndSave':
                    vscode.commands.executeCommand('git-going.fixAndSaveConflicts');
                    break;
                case 'onLogout':
                    vscode.commands.executeCommand('git-going.logout');
                    break;
                case 'onRefresh':
                    this._updateHtml(webviewView.webview);
                    break;
                case 'onFixSingleIssue':
                    vscode.commands.executeCommand('git-going.fixSingleIssue', data.value);
                    break;
                case 'onGoToLine': {
                    const lineNum = data.value;
                    const editor = vscode.window.activeTextEditor;
                    if (editor && typeof lineNum === 'number') {
                        const position = new vscode.Position(lineNum, 0);
                        editor.selection = new vscode.Selection(position, position);
                        editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
                    }
                    break;
                }
                case 'onGoToLocation': {
                    const { file, line } = data.value;
                    if (file && typeof line === 'number') {
                        const uri = vscode.Uri.file(file);
                        vscode.workspace.openTextDocument(uri).then(doc => {
                            vscode.window.showTextDocument(doc).then(editor => {
                                const position = new vscode.Position(line, 0);
                                editor.selection = new vscode.Selection(position, position);
                                editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
                            });
                        });
                    }
                    break;
                }
                case 'onFixByIndex': {
                    if (!this._latestIssues) return;
                    const issue = this._latestIssues[data.value];
                    if (issue) {
                        vscode.commands.executeCommand('git-going.fixSingleIssue', issue);
                    }
                    break;
                }
                case 'onPreviewFix':
                    vscode.commands.executeCommand('git-going.previewFix');
                    break;
                case 'onAnalyzeCode':
                    this._isAnalyzing = true;
                    this._updateHtml(webviewView.webview);
                    vscode.commands.executeCommand('git-going.triggerAnalysis');
                    break;
                case 'onCompareRepo':
                    vscode.commands.executeCommand('git-going.compareRepo', data.value);
                    break;
                case 'onPasteToken': {
                    const input = await vscode.window.showInputBox({
                        prompt: 'Paste your session tokens here (JSON from Web App)',
                        placeHolder: '{"accessToken": "...", "refreshToken": "..."}'
                    });
                    if (input) {
                        try {
                            const { accessToken, refreshToken } = JSON.parse(input);
                            const success = await this._authManager.loginWithSession(accessToken, refreshToken);
                            if (success) {
                                vscode.window.showInformationMessage('Manually logged in! 🚀');
                                setTimeout(() => {
                                    this.setAuthStatus(null);
                                    vscode.commands.executeCommand('git-going.triggerAnalysis');
                                }, 500);
                            }
                        } catch (e) {
                            vscode.window.showErrorMessage('Invalid token format.');
                        }
                    }
                    break;
                }
                case 'onNewRepoWeb':
                    vscode.commands.executeCommand('git-going.createLocalRepository');
                    break;
                case 'onOpenWebArchitect':
                    vscode.commands.executeCommand('git-going.openWebArchitect');
                    break;
                case 'onSyncWorkspace':
                    vscode.window.showInformationMessage('Sync Tree feature has been removed.');
                    break;
                case 'onClone':
                    vscode.commands.executeCommand('git.clone', data.value);
                    break;
                case 'MONITORING_READY_ACK':
                    console.log('[Handshake] UI Ready. Releasing pending analysis.');
                    vscode.commands.executeCommand('git-going.onUiReadyForAnalysis');
                    break;
                case 'onOpenWebRepositories': {
                    const config = vscode.workspace.getConfiguration('gitGoing');
                    const configUrl = config.get<string>('loginBaseUrl');
                    const loginBaseUrl = this._context.workspaceState.get<string>('git-going.loginBaseUrl') || configUrl || 'https://gitgoing.netlify.app';
                    const targetUrl = loginBaseUrl.replace(/\/$/, '');
                    vscode.env.openExternal(vscode.Uri.parse(targetUrl));
                    break;
                }
                case 'onCheckDbIntegrity':
                    this._isCheckingDb = true;
                    this._updateHtml(webviewView.webview);
                    vscode.commands.executeCommand('git-going.checkDbIntegrity');
                    break;
                case 'FORCE_SYNC_REPOS':
                    this._performDeltaCheck();
                    break;
            }
        });
    }

    private async _performDeltaCheck() {
        try {
            const { data: userData } = await this._authManager.getUser();
            if (!userData.user) return;
            const user = userData.user;

            const sb = await getSupabase();
            const { data: repos } = await sb
                .from('github_repositories')
                .select('*')
                .eq('user_id', user.id);

            // Shallow diff
            const hasChanged = JSON.stringify(repos) !== JSON.stringify(this._cachedRepos);

            if (hasChanged) {
                console.log('[DeltaCheck] State drift detected. Updating UI.');
                this._cachedRepos = repos;
                this._lastRepoFetch = Date.now();
                if (this._view) {
                    this._updateHtml(this._view.webview);
                }
            } else {
                console.log('[DeltaCheck] State integrity confirmed. No update needed.');
            }
        } catch (e) {
            console.error('[DeltaCheck] Failed:', e);
        }
    }
    public revive(panel: vscode.WebviewView) {
        this._view = panel;
    }

    public setAuthStatus(status: string | null) {
        this._authStatus = status;
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public async updateSyncStatus() {
        this._syncStatus = await this._gitService.getSyncStatus();
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public setAnalyzing(analyzing: boolean) {
        this._isAnalyzing = analyzing;
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public setHubInsight(message: string, score: number) {
        this._hubInsight = { message, score };
        this._repairReport = null; // Clear repair report on new analysis
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public setRepairReport(report: {
        title: string;
        fixed: string[];
        skipped: { item: string; reason: string }[];
        manual: string[];
    }) {
        this._repairReport = report;
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public setDbIntegrityReport(report: any) {
        this._dbIntegrityReport = report;
        this._isCheckingDb = false;
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public setDbChecking(checking: boolean) {
        this._isCheckingDb = checking;
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    public _updateDiagnostics(issues: Issue[]) {
        this._latestIssues = issues;
        if (this._view) {
            this._updateHtml(this._view.webview);
        }
    }

    private _getIssuesHtml(issues: Issue[]): string {
        if (issues.length === 0) {
            return `<div class="clean-state">
                        <div style="font-size: 24px; margin-bottom: 8px;">✨</div>
                        <div style="font-weight: bold; color: #10b981;">Clean Scope Confirmed</div>
                        <div style="font-size: 10px; opacity: 0.6; margin-top: 4px;">All architecture rules are being strictly followed.</div>
                    </div>`;
        }
        return issues.map((i, idx) => {
            // Store issue data safely in a data attribute and use index for lookup
            const reasoningHtml = i.reasoning ? `
                <div class="issue-reasoning" style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.05); font-size: 10px; line-height: 1.4; opacity: 0.8; font-style: italic;">
                    <strong>Basis:</strong> ${i.reasoning}
                </div>
            ` : '';

            return `
                    <div class="issue-item ${i.type}" data-issue-idx="${idx}" style="display: flex; flex-direction: column; gap: 4px; padding: 8px; margin-bottom: 6px; background: rgba(255,255,255,0.03); border-radius: 6px; border-left: 3px solid ${i.type === 'conflict' ? '#ef4444' : '#f59e0b'}; transition: all 0.15s ease;" onmouseenter="this.style.background='rgba(255,255,255,0.08)'" onmouseleave="this.style.background='rgba(255,255,255,0.03)'">
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                            <div class="issue-main" style="flex: 1; overflow: hidden; cursor: pointer;" onclick="post('onGoToLine', ${i.line})" title="Go to line ${i.line + 1}">
                                <span class="icon" style="margin-right: 6px;">${i.type === 'conflict' ? '🔴' : '⚠️'}</span>
                                <div class="issue-content" style="display: inline-block; overflow: hidden;">
                                    <div class="issue-msg" style="font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${i.message}</div>
                                    <div class="issue-loc" style="font-size: 9px; opacity: 0.5;">Line ${i.line + 1}</div>
                                </div>
                            </div>
                            <button class="fix-btn" data-fix-idx="${idx}" onclick="event.stopPropagation(); this.style.transform='scale(0.95)'; setTimeout(() => this.style.transform='scale(1)', 100); post('onFixByIndex', ${idx})" title="Fix this issue" style="background: #3b82f6; color: white; border: none; border-radius: 4px; padding: 4px 10px; font-size: 10px; cursor: pointer; flex-shrink: 0; transition: all 0.15s ease;" onmouseenter="this.style.background='#2563eb'" onmouseleave="this.style.background='#3b82f6'">🔧 Fix</button>
                        </div>
                        ${reasoningHtml}
                    </div>
                 `}).join('');
    }

    public async _updateHtml(webview: vscode.Webview) {
        let user = null;
        try {
            const { data } = await this._authManager.getUser();
            user = data.user;
        } catch (e) { }

        const isAG = await AntiGravityService.isAntiGravityProject();
        const agBadge = isAG ? `
            <div style="margin-top: 8px; display: flex; justify-content: center;">
                <span style="background: linear-gradient(135deg, #3b82f6, #8b5cf6); color: white; padding: 2px 10px; border-radius: 99px; font-size: 10px; font-weight: 800; letter-spacing: 0.05em; box-shadow: 0 2px 10px rgba(59, 130, 246, 0.3);">AG SPECIAL MODE</span>
            </div>
        ` : '';

        const selectedRepoId = this._context.workspaceState.get<string>('git-going.selectedRepoId');
        let userEmail = '';
        let repoListHtml = '';

        if (user) {
            userEmail = user.email || '';

            // Cache repos for 30 seconds to prevent blink during diagnostic updates
            const now = Date.now();
            if (!this._cachedRepos || (now - this._lastRepoFetch > 30000)) {
                const sb = await getSupabase();
                const { data: repos } = await sb
                    .from('github_repositories')
                    .select('*')
                    .eq('user_id', user.id);
                this._cachedRepos = repos;
                this._lastRepoFetch = now;
            }

            const repos = this._cachedRepos;
            const config = vscode.workspace.getConfiguration('gitGoing');
            const configUrl = config.get<string>('loginBaseUrl');
            const loginBaseUrl = this._context.workspaceState.get<string>('git-going.loginBaseUrl') || configUrl || 'https://gitgoing.netlify.app';

            if (repos && repos.length > 0) {
                repoListHtml = repos.map(repo => {
                    const isSelected = repo.id === selectedRepoId;
                    const activeClass = isSelected ? 'selected-repo' : '';

                    // [v16.1] Sync Status Logic
                    let syncLabel = 'CONNECTED';
                    let syncClass = 'public'; // default blue-ish

                    if (isSelected && this._syncStatus) {
                        const { ahead, behind, statusColor, branchName } = this._syncStatus;
                        syncClass = statusColor === 'red' ? 'sync-warning' : 'sync-safe';
                        if (behind > 0) syncLabel = `BEHIND (${behind})`;
                        else if (ahead > 0) syncLabel = `AHEAD (${ahead})`;
                        else syncLabel = `SYNCED`;
                    }

                    const statusBadge = isSelected ? `<span class="repo-badge ${syncClass}">${syncLabel}</span>` : '';
                    const visibility = repo.is_private ? 'Private' : 'Public';
                    const visibilityClass = repo.is_private ? 'private' : 'public';

                    return `
                    <div class="repo-item ${activeClass}">
                        <div onclick="post('onSelectRepo', '${repo.id}')" style="cursor: pointer; flex: 1; overflow: hidden;">
                            <div class="repo-name" title="${repo.repo_full_name}">${repo.repo_full_name} ${statusBadge}</div>
                        </div>
                        <div style="display: flex; gap: 6px; align-items: center; flex-shrink: 0;">
                             <button class="badge-btn compare-btn" onclick="post('onCompareRepo', '${repo.id}')" title="Compare Branches via Web Dashboard">Compare</button>
                             <button class="badge-btn clone-btn" onclick="post('onClone', 'https://github.com/${repo.repo_full_name}.git')" title="Clone in VS Code">Clone</button>
                             <div class="repo-status ${visibilityClass}">
                                 ${visibility}
                             </div>
                        </div>
                    </div>
                `;
                }).join('');
            } else {
                repoListHtml = `
                    <div class="empty-state">
                        <p>No linked repositories found.</p>
                        <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 12px;">
                            <a href="${loginBaseUrl}/repositories" class="button" style="font-size: 11px; background: var(--vscode-button-secondaryBackground);">Link Repos via Web</a>
                            <button class="button" onclick="post('onNewRepoWeb')" style="font-size: 11px; background: #2563eb; color: white;">🚀 Create New Repo & Upload</button>
                        </div>
                    </div>`;
            }
        }

        if (!user) {
            repoListHtml = `
                <div class="empty-state" style="text-align: center; padding: 20px;">
                    <div style="font-size: 32px; margin-bottom: 12px;">🚢</div>
                    <div style="font-size: 14px; font-weight: bold; margin-bottom: 8px;">Welcome to Git Going!</div>
                    <p style="font-size: 11px; opacity: 0.8; line-height: 1.5;">Architect mode monitors your code in real-time to prevent architectural debt and SQL conflicts.</p>
                </div>
            `;
        }

        const issuesHtml = this._getIssuesHtml(this._latestIssues);

        let insightHtml = '';
        const isMergeReady = this._latestIssues.length === 0;

        if (this._isAnalyzing) {
            insightHtml = `
                <div class="card" style="border-left: 3px solid #3b82f6; background: rgba(59, 130, 246, 0.05); margin-bottom: 12px;">
                    <div class="card-header">🧠 Hub Insight</div>
                    <div class="card-content" style="display: flex; flex-direction: column; align-items: center; padding: 16px;">
                        <div class="spinner"></div>
                        <p style="font-size: 11px; text-align: center; margin-top: 8px; opacity: 0.8;">Waking up Hub intelligence...</p>
                    </div>
                </div>
            `;
        } else if (this._hubInsight) {
            // [v13.9] Color based on Merge Ready status
            const statusColor = isMergeReady ? '#10b981' : '#ef4444';
            const statusLabel = isMergeReady ? '✅ Merge Ready' : `🔴 ${this._latestIssues.length} Conflicts`;
            const statusMessage = isMergeReady
                ? 'All conflicts resolved. Ready to merge safely! 🎉'
                : `${this._latestIssues.length} conflicts remaining. Fix them individually or use [Fix All].`;

            insightHtml = `
                <div class="card" style="border-left: 3px solid ${statusColor}; background: ${statusColor}11; margin-bottom: 12px; animation: slideIn 0.3s ease-out;">
                    <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-weight: bold;">🧠 Hub Insight</span>
                        <span class="status-badge" style="background: ${statusColor}22; color: ${statusColor}; border: 1px solid ${statusColor}44; padding: 2px 8px; border-radius: 12px; font-size: 10px; font-weight: bold;">${statusLabel}</span>
                    </div>
                    <div class="card-content">
                        <p style="font-size: 11px; line-height: 1.5; color: var(--vscode-foreground); margin-bottom: 8px;">${statusMessage}</p>
                        <p style="font-size: 10px; line-height: 1.4; color: var(--vscode-foreground); opacity: 0.7; white-space: pre-wrap;">${this._hubInsight.message}</p>
                        <div style="margin-top: 8px; font-size: 10px; opacity: 0.5; text-align: right; font-style: italic;">— Apollon Edge Reasoning</div>
                    </div>
                </div>
            `;
        }

        let repairHtml = '';
        if (this._repairReport) {
            const fixedHtml = this._repairReport.fixed.length > 0 ? `
                <div style="margin-bottom: 12px;">
                    <div style="font-size: 10px; font-weight: bold; color: #10b981; margin-bottom: 4px;">✅ Repairs Completed (${this._repairReport.fixed.length} items)</div>
                    <ul style="margin: 0; padding-left: 16px; font-size: 10px; opacity: 0.9; line-height: 1.5;">
                        ${this._repairReport.fixed.map((f: string) => `<li>${f}</li>`).join('')}
                    </ul>
                </div>
            ` : '';

            const skippedHtml = this._repairReport.skipped.length > 0 ? `
                <div style="margin-bottom: 12px; padding: 8px; background: rgba(234, 179, 8, 0.1); border-radius: 4px; border-left: 2px solid #eab308;">
                    <div style="font-size: 10px; font-weight: bold; color: #eab308; margin-bottom: 4px;">⚠️ Intentionally Skipped (${this._repairReport.skipped.length} items)</div>
                    <ul style="margin: 0; padding-left: 16px; font-size: 10px; opacity: 0.9; line-height: 1.5;">
                        ${this._repairReport.skipped.map((s: { item: string; reason: string }) => `<li>${s.item}<br/><span style="font-size: 9px; opacity: 0.6;">💡 Reason: ${s.reason}</span></li>`).join('')}
                    </ul>
                </div>
            ` : '';

            const manualHtml = this._repairReport.manual.length > 0 ? `
                <div style="padding: 8px; background: rgba(239, 68, 68, 0.1); border-radius: 4px; border-left: 2px solid #ef4444;">
                    <div style="font-size: 10px; font-weight: bold; color: #ef4444; margin-bottom: 4px;">🔴 Manual Review Required (${this._repairReport.manual.length} items)</div>
                    <ul style="margin: 0; padding-left: 16px; font-size: 10px; opacity: 0.9; line-height: 1.5;">
                        ${this._repairReport.manual.map((m: string) => `<li>${m}</li>`).join('')}
                    </ul>
                </div>
            ` : '';

            repairHtml = `
                <div class="card" style="border-left: 3px solid #10b981; background: rgba(16, 185, 129, 0.03); margin-bottom: 12px; animation: slideIn 0.3s ease-out;">
                    <div class="card-header" style="color: #10b981; font-weight: bold;">📊 Repair Report</div>
                    <div class="card-content">
                        <div style="font-size: 11px; margin-bottom: 10px; font-weight: 600;">${this._repairReport.title}</div>
                        ${fixedHtml}
                        ${skippedHtml}
                        ${manualHtml}
                    </div>
                </div>
            `;
        }

        let dbReportHtml = '';
        if (this._dbIntegrityReport || this._isCheckingDb) {
            let statusColor = '#8b5cf6'; // Default Purple
            let statusIcon = '🛡️';

            if (this._dbIntegrityReport?.status === 'Critical') {
                statusColor = '#ef4444'; // Red
                statusIcon = '🚨';
            } else if (this._dbIntegrityReport?.status === 'Warnings') {
                statusColor = '#f59e0b'; // Orange
                statusIcon = '⚠️';
            } else if (this._dbIntegrityReport?.status === 'Healthy') {
                statusColor = '#10b981'; // Green
                statusIcon = '✅';
            }

            dbReportHtml = `
                <div class="card" style="border-left: 3px solid ${statusColor}; background: ${statusColor}11; margin-bottom: 12px;">
                    <div class="card-header" style="color: ${this._dbIntegrityReport?.status === 'Critical' ? '#ef4444' : (this._dbIntegrityReport?.status === 'Warnings' ? '#f59e0b' : '#10b981')}; display: flex; justify-content: space-between; align-items: center;">
                        <span>${this._dbIntegrityReport?.status === 'Critical' ? '🚨' : (this._dbIntegrityReport?.status === 'Warnings' ? '⚠️' : '🛡️')} DB Integrity</span>
                        <span style="font-size: 9px; opacity: 0.8;">${this._dbIntegrityReport?.status?.toUpperCase() || 'CHECKING...'}</span>
                    </div>
                    <div class="card-content">
                         ${this._isCheckingDb ? `
                            <div style="display: flex; align-items: center; justify-content: center; padding: 20px;">
                                <div class="spinner"></div>
                            </div>
                         ` : `
                             <div style="font-size: 11px; margin-bottom: 6px; font-weight: 500;">
                                ${this._dbIntegrityReport?.status === 'Healthy' ? 'Schema & Code are synced.' : 'Mismatches detected.'}
                             </div>
                             <div style="font-size: 10px; opacity: 0.8; display: flex; gap: 8px; margin-bottom: 8px;">
                                <span>📦 Tables: <strong>${this._dbIntegrityReport?.tables?.length || 0}</strong></span>
                                <span>🏷️ Types: <strong>${this._dbIntegrityReport?.types?.length || 0}</strong></span>
                             </div>

                             ${this._dbIntegrityReport?.issues && this._dbIntegrityReport.issues.length > 0 ? `
                                <div style="margin-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 8px;">
                                    <div style="font-size: 10px; font-weight: bold; margin-bottom: 4px; opacity: 0.8;">Detected Issues (Click to Navigate)</div>
                                    ${this._dbIntegrityReport.issues.map((iss, idx) => {
                const filePath = (iss.filePath || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                const lineNum = iss.line || 0;
                const bgColor = iss.severity === 'error' ? 'rgba(239, 68, 68, 0.05)' : 'rgba(245, 158, 11, 0.05)';
                const bgHover = iss.severity === 'error' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)';
                const borderColor = iss.severity === 'error' ? '#ef4444' : '#f59e0b';
                return `
                                            <div class="issue-item" data-db-idx="${idx}" 
                                                 style="border-left: 2px solid ${borderColor}; background: ${bgColor}; cursor: pointer; transition: background 0.15s ease; padding: 6px; margin-bottom: 4px; border-radius: 4px;" 
                                                 onclick="post('onGoToLocation', {file: '${filePath}', line: ${lineNum}})"
                                                 onmouseenter="this.style.background='${bgHover}'"
                                                 onmouseleave="this.style.background='${bgColor}'"
                                                 title="Click to navigate">
                                                <div class="issue-content">
                                                    <div class="issue-msg" style="font-size: 11px;">${iss.message}</div>
                                                    <div class="issue-loc" style="font-size: 9px; opacity: 0.5;">${iss.file}:${lineNum + 1}</div>
                                                </div>
                                            </div>
                                        `;
            }).join('')}
                                </div>
                             ` : ''}
                         `}
                    </div>
                </div>
            `;
        }

        webview.html = this._getHtmlForWebview(!!user, userEmail, repoListHtml, issuesHtml, this._latestIssues.length, insightHtml, repairHtml, dbReportHtml, agBadge);
    }

    private _getLoadingHtml() {
        return `< !DOCTYPE html >
    <html lang="en" >
        <body style="font-family: sans-serif; padding: 20px; color: #ccc;" >
            Loading...
</body>
    </html>`;
    }

    private _getHtmlForWebview(isLoggedIn: boolean, userEmail: string, repoListHtml: string, issuesHtml: string, issueCount: number, insightHtml: string, repairHtml: string, dbReportHtml: string | undefined, agBadge: string) {
        return `<!DOCTYPE html>
			<html lang="en">
			<head>
				<meta charset="UTF-8">
				<meta name="viewport" content="width=device-width, initial-scale=1.0">
                <style>
                    @keyframes slideIn {
                        from { transform: translateY(-10px); opacity: 0; }
                        to { transform: translateY(0); opacity: 1; }
                    }
                    @keyframes pulse {
                        0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.4); }
                        70% { box-shadow: 0 0 0 6px rgba(59, 130, 246, 0); }
                        100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
                    }
                    @keyframes spin {
                        to { transform: rotate(360deg); }
                    }
                    .spinner {
                        width: 20px;
                        height: 20px;
                        border: 2px solid rgba(59, 130, 246, 0.2);
                        border-top-color: #3b82f6;
                        border-radius: 50%;
                        animation: spin 0.8s linear infinite;
                    }
                    body { font-family: var(--vscode-font-family); padding: 16px; color: var(--vscode-foreground); background-color: var(--vscode-sideBar-background); }
                    .header { margin-bottom: 20px; text-align: center; }
                    .header h2 { font-size: 16px; margin-bottom: 4px; font-weight: 600; }
                    .card { background: var(--vscode-editor-background); border: 1px solid var(--vscode-widget-border); border-radius: 6px; padding: 0; margin-bottom: 16px; overflow: hidden; }
                    .card-header { padding: 8px 12px; background: var(--vscode-sideBarSectionHeader-background); font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.9; }
                    .card-content { padding: 12px; }
                    
                    .button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 8px 12px; width: 100%; border-radius: 4px; cursor: pointer; text-align: center; display: block; box-sizing: border-box; text-decoration: none; font-size: 12px; }
                    .button:hover { background: var(--vscode-button-hoverBackground); }
                    .icon-btn { background: none; border: 1px solid var(--vscode-widget-border); color: var(--vscode-foreground); padding: 2px 6px; border-radius: 3px; cursor: pointer; font-size: 10px; }
                    .icon-btn:hover { background: var(--vscode-toolbar-hoverBackground); }
                    
                    .repo-item { padding: 8px 0; border-bottom: 1px solid var(--vscode-widget-border); display: flex; justify-content: space-between; align-items: center; }
                    .repo-item:last-child { border-bottom: none; }
                    .repo-name { font-weight: 500; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                    .repo-status { font-size: 9px; padding: 2px 6px; border-radius: 4px; background: #333; font-weight: 600; text-transform: uppercase; }
                    .repo-status.public { background: #0369a1; color: #fff; }
                    .repo-status.private { background: #475569; color: #fff; }
                    
                    .badge-btn { 
                        background: var(--vscode-button-background); 
                        color: var(--vscode-button-foreground); 
                        border: none; 
                        padding: 2px 8px; 
                        border-radius: 4px; 
                        cursor: pointer; 
                        font-size: 10px; 
                        font-weight: 600;
                        transition: filter 0.2s;
                    }
                    .badge-btn:hover { filter: brightness(1.2); }
                    .clone-btn { background: #2563eb; color: white; }
                    .compare-btn { background: #9333ea; color: white; margin-right: 4px; }
                    
                    .issue-item { display: flex; gap: 8px; padding: 8px; background: rgba(255,0,0,0.1); border-radius: 4px; margin-bottom: 6px; border: 1px solid rgba(255,0,0,0.2); }
                    .issue-item.style { background: rgba(255,255,0,0.1); border-color: rgba(255,255,0,0.2); }
                    .issue-content { flex: 1; }
                    .issue-msg { font-size: 12px; margin-bottom: 2px; line-height: 1.4; }
                    .issue-loc { font-size: 10px; opacity: 0.7; }
                    
                    .clean-state { text-align: center; color: var(--vscode-descriptionForeground); font-size: 13px; padding: 10px; opacity: 0.8; }
                    .empty-state { text-align: center; color: var(--vscode-descriptionForeground); font-size: 12px; }

                    .status-badge { display: inline-block; padding: 4px 8px; border-radius: 99px; font-size: 11px; font-weight: bold; margin-bottom: 12px; }
                    .status-ok { background: #15803d; color: white; }
                    .status-error { background: #b91c1c; color: white; }

                    .selected-repo { background-color: rgba(21, 128, 61, 0.1); border: 1px solid rgba(21, 128, 61, 0.3); padding: 8px; border-radius: 4px; }
                    .repo-badge { font-size: 8px; background: #666; color: white; padding: 2px 5px; border-radius: 3px; margin-left: 6px; font-weight: 800; }
                    .sync-safe { background: #2563eb !important; }
                    .sync-warning { background: #ef4444 !important; animation: pulse-red 2s infinite; }
                    @keyframes pulse-red {
                        0% { opacity: 1; }
                        50% { opacity: 0.7; }
                        100% { opacity: 1; }
                    }
                    
                    .user-badge { font-size: 10px; opacity: 0.6; text-align: center; margin-bottom: 16px; display: block; }

                    /* Toggle Switch Refined */
                    .toggle-container { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
                    .toggle-btn { 
                        padding: 6px 12px; 
                        border-radius: 4px; 
                        font-size: 11px; 
                        font-weight: 800; 
                        cursor: pointer; 
                        border: 1px solid var(--vscode-widget-border);
                        transition: all 0.2s;
                        min-width: 60px;
                        text-align: center;
                    }
                    .toggle-on { background: #15803d; color: white; border-color: #166534; }
                    .toggle-off { background: #334155; color: #cbd5e1; border-color: #1e293b; }
                    .toggle-btn:hover { filter: brightness(1.2); transform: translateY(-1px); }
                </style>
			</head>
			<body>
                <div class="header">
                    <h2>Git Going</h2>
                    <p style="font-size: 12px; opacity: 0.7;">Architect Assistant</p>
                    <a href="mailto:SigDingir@gmail.com" style="font-size: 10px; color: var(--vscode-textLink-foreground); text-decoration: none; display: block; margin-bottom: 4px;">Support: SigDingir@gmail.com</a>
                    ${agBadge}
                </div>

                ${isLoggedIn ? `<span class="user-badge">Logged in as: ${userEmail}</span>` : ''}

                <div class="container">
                    ${repairHtml}
                    ${dbReportHtml || ''}
                    ${insightHtml}

                    <div class="card">
                    <div class="card-header">Architect Hub</div>
                    <div class="card-content">
                        <div style="font-size: 10px; opacity: 0.6; margin-bottom: 8px; text-align: center;">⚡ Powered by GitHub AI</div>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                            <button class="button" style="background: #0891b2; color: white;" onclick="post('onAnalyzeCode')">🔍 Analyze Code</button>
                            <button class="button" style="background: ${this._dbIntegrityReport?.status === 'Critical' ? '#ef4444' : (this._dbIntegrityReport?.status === 'Warnings' ? '#f59e0b' : '#10b981')}; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.2; padding: 6px;" onclick="post('onCheckDbIntegrity')">
                                <span style="font-size: 11px; font-weight: bold;">${this._dbIntegrityReport?.status === 'Critical' ? '🚨' : (this._dbIntegrityReport?.status === 'Warnings' ? '⚠️' : '🛡️')} Check DB</span>
                                <span style="font-size: 9px; opacity: 0.8;">${this._dbIntegrityReport?.status || 'Unknown'}</span>
                            </button>
                            
                            <button class="button" style="background: #10b981; color: white; grid-column: 1 / -1;" onclick="post('onFixAndSave')">💾 Fix & Save (Recommended)</button>
                            
                            <button class="button" style="background: #f59e0b; color: white; font-size: 11px;" onclick="console.log('[Fix All] Button clicked'); post('onFixAll')">⚡ Fix All</button>
                            <button class="button" style="background: #475569; color: white; font-size: 11px;" onclick="post('onPreviewFix')">👁️ Preview</button>
                            
                            <button class="button" style="background: #7c3aed; color: white; grid-column: 1 / -1;" onclick="post('onSynthesizeArchitecture')">✨ Synthesize Architecture</button>
                        </div>
                        
                            <button class="button" style="width: 100%; background: #2563eb; color: white;" onclick="post('onOpenWebArchitect')">📊 Architect Dashboard</button>
                        </div>
                        
                        <div id="issues-container" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--vscode-widget-border);">
                            ${issuesHtml}
                        </div>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">Advanced Controls</div>
                    <div class="card-content">
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                            <button class="button" style="background: #475569; color: white; font-size: 11px;" onclick="post('onPreviewFix')">👁️ Preview Fix</button>
                            <button class="button" style="background: #6366f1; color: white; font-size: 11px;" onclick="post('onRefresh')">↺ Force UI Refresh</button>
                        </div>
                    </div>
                </div>

                ${!isLoggedIn ? `
                <div class="card">
                    <div class="card-header" style="display:flex; justify-content:space-between; align-items:center;">
                        <span>Authentication</span>
                        <span title="Configure Web App URL" style="cursor: pointer; opacity: 0.7; font-size: 12px;" onclick="post('onSetLoginUrl')">⚙️</span>
                    </div>
                    <div class="card-content">
                        <p style="font-size: 12px; margin-bottom: 12px; opacity: 0.8;">Connect via Web to manage repositories.</p>
                        <button class="button" onclick="post('onLogin')">Fast Login with Browser</button>
                        ${this._authStatus ? `<p style="font-size: 10px; color: #3b82f6; margin-top: 8px; text-align: center;">${this._authStatus}</p>` : ''}
                        
                        <div style="margin-top: 12px; text-align: center;">
                            <button onclick="post('onPasteToken')" style="background: none; border: none; color: var(--vscode-textLink-foreground); cursor: pointer; font-size: 11px; text-decoration: underline;">
                                Redirect not working? Paste Token Manually
                            </button>
                        </div>
                    </div>
                </div>
                ` : `
                <div class="card">
                    <div class="card-header" style="display:flex; justify-content:space-between; align-items:center;">
                        <span>Repositories</span>
                        <div style="display:flex; gap: 8px; align-items: center;">
                            <span title="Add Repository via Web" style="cursor: pointer; opacity: 0.9; font-size: 14px; font-weight: bold; color: var(--vscode-textLink-foreground);" onclick="post('onOpenWebRepositories')">+</span>
                            <span title="Refresh List" style="cursor: pointer; opacity: 0.7;" onclick="post('onRefresh')">↺</span>
                            <span title="Logout" style="cursor: pointer; opacity: 0.7;" onclick="post('onLogout')">🚪</span>
                        </div>
                    </div>
                    <div class="card-content">
                        <div class="repo-list">
                            ${repoListHtml}
                        </div>
                    </div>
                </div>
                `}
                </div>

                <script>
                    const vscode = acquireVsCodeApi();
                    function post(type, value) {
                        console.log('[Sidebar] Sending message:', type, value);
                        vscode.postMessage({ type, value });
                    }

                    window.addEventListener('message', event => {
                        const message = event.data;
                        switch (message.type) {
                            case 'MONITORING_READY_CHECK':
                                console.log('[Handshake] Received Ready Check');
                                post('MONITORING_READY_ACK', true);
                                break;
                            case 'SYNC_REPOS':
                                post('FORCE_SYNC_REPOS', true);
                                break;
                        }
                    });

                    function analyzeCode() {
                        post('onAnalyzeCode');
                    }
                </script>
			</body>
			</html>`;
    }
}
