import * as vscode from 'vscode';

export interface Issue {
    type: 'conflict' | 'style' | 'error';
    message: string;
    line: number;
    startColumn?: number;
    endColumn?: number;
    reasoning?: string;
    fix?: string;
}

export class SidebarProvider implements vscode.WebviewViewProvider {
    _view?: vscode.WebviewView;
    private _latestIssues: Issue[] = [];

    constructor(
        private readonly _extensionUri: vscode.Uri,
        private readonly _context: vscode.ExtensionContext
    ) { }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        this._updateHtml(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async (data) => {
            switch (data.type) {
                case 'onAnalyzeCode':
                    vscode.commands.executeCommand('git-going.analyzeCode');
                    break;
                case 'onFixAll':
                    vscode.commands.executeCommand('git-going.fixAllIssues');
                    break;
                case 'onGoToLine':
                    const lineNum = data.value;
                    const editor = vscode.window.activeTextEditor;
                    if (editor && typeof lineNum === 'number') {
                        const position = new vscode.Position(lineNum, 0);
                        editor.selection = new vscode.Selection(position, position);
                        editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
                    }
                    break;
                case 'onRefresh':
                    this._updateHtml(webviewView.webview);
                    break;
            }
        });
    }

    public updateDiagnostics(issues: Issue[]) {
        this._latestIssues = issues;
        if (this._view) {
            const issuesHtml = this._getIssuesHtml(issues);
            this._view.webview.postMessage({
                type: 'UPDATE_ISSUES',
                html: issuesHtml,
                count: issues.length
            });
        }
    }

    private _getIssuesHtml(issues: Issue[]): string {
        if (issues.length === 0) {
            return `<div class="clean-state">
                        <div style="font-size: 24px; margin-bottom: 8px;">✨</div>
                        <div style="font-weight: bold; color: #10b981;">Clean Scope Confirmed</div>
                        <div style="font-size: 10px; opacity: 0.6; margin-top: 4px;">All architecture rules are being followed.</div>
                    </div>`;
        }
        return issues.map((i, idx) => `
            <div class="issue-item ${i.type}" onclick="post('onGoToLine', ${i.line})" style="cursor: pointer; display: flex; flex-direction: column; gap: 4px; padding: 8px; margin-bottom: 6px; background: rgba(255,255,255,0.03); border-radius: 6px; border-left: 3px solid ${i.type === 'conflict' ? '#ef4444' : '#f59e0b'};">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <span style="margin-right: 6px;">${i.type === 'conflict' ? '🔴' : '⚠️'}</span>
                        <span style="font-size: 11px;">${i.message}</span>
                    </div>
                    <span style="font-size: 9px; opacity: 0.5;">Line ${i.line + 1}</span>
                </div>
                ${i.reasoning ? `<div style="margin-top: 4px; font-size: 10px; opacity: 0.7; font-style: italic;">${i.reasoning}</div>` : ''}
            </div>
        `).join('');
    }

    private _updateHtml(webview: vscode.Webview) {
        const issuesHtml = this._getIssuesHtml(this._latestIssues);
        const issueCount = this._latestIssues.length;
        const statusColor = issueCount === 0 ? '#10b981' : '#ef4444';
        const statusLabel = issueCount === 0 ? '✅ All Clear' : `🔴 ${issueCount} Issues`;

        webview.html = `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
                body { 
                    font-family: var(--vscode-font-family); 
                    padding: 16px; 
                    color: var(--vscode-foreground); 
                    background-color: var(--vscode-sideBar-background); 
                }
                .header { margin-bottom: 20px; text-align: center; }
                .header h2 { font-size: 16px; margin-bottom: 4px; font-weight: 600; }
                .card { 
                    background: var(--vscode-editor-background); 
                    border: 1px solid var(--vscode-widget-border); 
                    border-radius: 6px; 
                    padding: 0; 
                    margin-bottom: 16px; 
                    overflow: hidden; 
                }
                .card-header { 
                    padding: 8px 12px; 
                    background: var(--vscode-sideBarSectionHeader-background); 
                    font-size: 11px; 
                    font-weight: 600; 
                    text-transform: uppercase; 
                    letter-spacing: 0.5px; 
                }
                .card-content { padding: 12px; }
                .button { 
                    background: var(--vscode-button-background); 
                    color: var(--vscode-button-foreground); 
                    border: none; 
                    padding: 8px 12px; 
                    width: 100%; 
                    border-radius: 4px; 
                    cursor: pointer; 
                    font-size: 12px; 
                    margin-bottom: 8px;
                }
                .button:hover { background: var(--vscode-button-hoverBackground); }
                .button.primary { background: #0891b2; }
                .button.secondary { background: #f59e0b; }
                .clean-state { 
                    text-align: center; 
                    color: var(--vscode-descriptionForeground); 
                    font-size: 13px; 
                    padding: 10px; 
                }
                .status-badge {
                    display: inline-block;
                    padding: 4px 10px;
                    border-radius: 99px;
                    font-size: 11px;
                    font-weight: bold;
                    background: ${statusColor}22;
                    color: ${statusColor};
                    border: 1px solid ${statusColor}44;
                    margin-bottom: 12px;
                }
                .web-badge {
                    background: linear-gradient(135deg, #3b82f6, #8b5cf6);
                    color: white;
                    padding: 2px 10px;
                    border-radius: 99px;
                    font-size: 10px;
                    font-weight: 800;
                    display: inline-block;
                    margin-top: 8px;
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h2>Git Going</h2>
                <p style="font-size: 12px; opacity: 0.7;">Architect Assistant</p>
                <span class="web-badge">WEB EXTENSION</span>
            </div>

            <div class="card">
                <div class="card-header" style="display: flex; justify-content: space-between; align-items: center;">
                    <span>Architect Hub</span>
                    <span class="status-badge">${statusLabel}</span>
                </div>
                <div class="card-content">
                    <div style="font-size: 10px; opacity: 0.6; margin-bottom: 8px; text-align: center;">⚡ For vscode.dev & github.dev</div>
                    <button class="button primary" onclick="post('onAnalyzeCode')">🔍 Analyze Code</button>
                    <button class="button secondary" onclick="post('onFixAll')">⚡ Fix All Issues</button>
                    
                    <div id="issues-container" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--vscode-widget-border);">
                        ${issuesHtml}
                    </div>
                </div>
            </div>

            <div style="text-align: center; font-size: 10px; opacity: 0.5; margin-top: 16px;">
                <span onclick="post('onRefresh')" style="cursor: pointer;">↺ Refresh</span>
            </div>

            <script>
                const vscode = acquireVsCodeApi();
                function post(type, value) {
                    vscode.postMessage({ type, value });
                }

                window.addEventListener('message', event => {
                    const message = event.data;
                    if (message.type === 'UPDATE_ISSUES') {
                        const container = document.getElementById('issues-container');
                        if (container) {
                            container.innerHTML = message.html;
                        }
                        // Refresh the whole view to update status badge
                        if (message.count !== undefined) {
                            post('onRefresh');
                        }
                    }
                });
            </script>
        </body>
        </html>`;
    }
}
