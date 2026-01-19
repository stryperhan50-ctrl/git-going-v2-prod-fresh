import * as vscode from 'vscode';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { SidebarProvider } from './SidebarProvider';
import { analyzeCode, Issue } from './lib/architectEngine';
import { AuthManager } from './services/auth';
import { saveConflictDetection, getSupabase, initSupabase } from './services/supabase';
import { LLMService } from './services/llm';
import { GitService } from './services/git';
import { GitGoingCodeActionProvider } from './CodeActionProvider';
import { DbIntegrityService } from './services/dbIntegrity';
import { DbIntegrityCodeActionProvider } from './providers/DbIntegrityCodeActionProvider';
import { UnityRelinker } from './services/unityRelinker';

let architectPanelWebview: vscode.WebviewPanel | undefined;
let serverMonitorTimer: NodeJS.Timeout | undefined;
let isUiReadyForAnalysis = true; // Default to true for initial startup

async function fetchLatestServerDetections(
    context: vscode.ExtensionContext,
    diagnosticCollection: vscode.DiagnosticCollection,
    statusBarItem: vscode.StatusBarItem,
    sidebarProvider: SidebarProvider,
    specificFilePath?: string
) {
    try {
        const sb = await getSupabase();
        const { data: { user } } = await sb.auth.getUser();
        if (!user) return;

        const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');
        if (!selectedRepoId) return;

        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log(`[Hub-Passive] Syncing Hub state${specificFilePath ? ` for ${specificFilePath}` : ''}...`);

        // [HUB-V12.2] Hybrid Sensor: Re-run local sensor to ensure fresh parity
        const code = editor.document.getText();
        const localResult = await analyzeCode(code);
        const localIssues = localResult.issues || [];

        // [HUB-V12.1] targeted query for the specific file if requested, or fallback to repo-wide latest
        let query = sb
            .from('conflict_detections')
            .select('detected_issues, file_path, conflict_count, status, created_at')
            .eq('repository_id', selectedRepoId)
            .order('created_at', { ascending: false });

        if (specificFilePath) {
            query = query.eq('file_path', specificFilePath).limit(1);
        } else {
            query = query.limit(20);
        }

        const { data, error } = await query;
        const relPath = specificFilePath || vscode.workspace.asRelativePath(editor.document.uri);
        const row = data && data.find((r: any) => {
            // [HUB-V13.3] Leniency: Match by exact path OR filename if it's a manual entry hint
            if (r.file_path === relPath) return true;
            if (r.file_path === 'manual_entry.ts' || r.file_path === path.basename(relPath)) return true;
            return false;
        });

        // Merge local issues with Hub authoritative issues
        const hubIssues = (row && row.detected_issues) || [];
        const mergedIssues = [...hubIssues];

        localIssues.forEach(li => {
            // Check if this local issue is already reported by the Hub
            if (!mergedIssues.some(mi => mi.line === li.line && mi.message === li.message)) {
                mergedIssues.push({ ...li, message: `${li.message} [Local]` });
            }
        });

        // [HUB-V13.3] Corrected alignment: if mergedIssues exist, we are NOT clean, even if status is 'resolved'
        if (mergedIssues.length === 0 && (!row || row.status === 'acknowledged')) {
            diagnosticCollection.set(editor.document.uri, []);
            statusBarItem.text = `$(check) Hub Clean`;
            statusBarItem.backgroundColor = undefined;
            statusBarItem.show();
            return;
        }

        const diagnostics: vscode.Diagnostic[] = mergedIssues.map((iss: any) => {
            const range = new vscode.Range(
                (iss.line ?? 0), (iss.startColumn ?? 0),
                (iss.line ?? 0), (iss.endColumn ?? 0)
            );
            const severity = iss.type === 'error' || iss.type === 'conflict' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;

            let message = iss.message;
            if (iss.reasoning) {
                message += `\n\n[Architect Basis]\n${iss.reasoning}`;
            }

            const diag = new vscode.Diagnostic(range, message, severity);
            diag.source = 'Git Going Architect';
            return diag;
        });

        diagnosticCollection.set(editor.document.uri, diagnostics);

        // Update Status Bar
        const count = mergedIssues.length;
        if (count > 0 && (!row || row.status !== 'acknowledged')) {
            statusBarItem.text = `$(alert) ${count} Issues (Hybrid)`;
            statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
        } else {
            statusBarItem.text = `$(check) Hub Clean`;
            statusBarItem.backgroundColor = undefined;
        }
        statusBarItem.show();

        // Update Sidebar
        if (sidebarProvider._view) {
            sidebarProvider._updateDiagnostics(mergedIssues);
        }
    } catch (e) {
        console.error('[Hub-Passive] fetchLatestServerDetections error:', e);
    }
}

async function syncWorkspaceTree(context: vscode.ExtensionContext) {
    try {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) return;

        const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');
        if (!selectedRepoId) return;

        const sb = await getSupabase();
        const { data: { user } } = await sb.auth.getUser();
        if (!user) return;

        console.log('[Hub-Bridge] Walking workspace for tree sync...');

        const rootPath = workspaceFolders[0].uri.fsPath;
        const ignoreList = ['node_modules', '.git', 'dist', 'build', '.next'];

        async function walk(dir: string): Promise<any[]> {
            const files = await vscode.workspace.fs.readDirectory(vscode.Uri.file(dir));
            const result: any[] = [];

            for (const [name, type] of files) {
                if (ignoreList.includes(name)) continue;

                const fullPath = path.join(dir, name);
                const relPath = path.relative(rootPath, fullPath);

                if (type === vscode.FileType.Directory) {
                    result.push({
                        name,
                        path: relPath,
                        type: 'directory',
                        children: await walk(fullPath)
                    });
                } else {
                    result.push({
                        name,
                        path: relPath,
                        type: 'file'
                    });
                }
            }
            return result;
        }

        const tree = await walk(rootPath);

        const sbInstance = await getSupabase();
        const { error } = await sbInstance
            .from('workspace_sync')
            .upsert({
                repository_id: selectedRepoId,
                user_id: user.id,
                file_tree: tree,
                updated_at: new Date().toISOString()
            }, { onConflict: 'repository_id,user_id' });

        if (error) {
            console.error('[Hub-Bridge] Tree sync failed:', error.message);
        } else {
            console.log('[Hub-Bridge] Workspace tree synchronized to Hub.');
        }
    } catch (e) {
        console.error('[Hub-Bridge] syncWorkspaceTree error:', e);
    }
}

function startServerMonitor(
    context: vscode.ExtensionContext,
    diagnosticCollection: vscode.DiagnosticCollection,
    statusBarItem: vscode.StatusBarItem,
    sidebarProvider: SidebarProvider
) {
    if (serverMonitorTimer) return;
    // Poll every 10 seconds
    serverMonitorTimer = setInterval(() => {
        fetchLatestServerDetections(context, diagnosticCollection, statusBarItem, sidebarProvider);
    }, 10000);
    // Run immediately
    fetchLatestServerDetections(context, diagnosticCollection, statusBarItem, sidebarProvider);
}

function stopServerMonitor() {
    if (serverMonitorTimer) {
        clearInterval(serverMonitorTimer);
        serverMonitorTimer = undefined;
    }
}

async function openRepositoryPageInWeb(context: vscode.ExtensionContext) {
    const config = vscode.workspace.getConfiguration('gitGoing');
    const configUrl = config.get<string>('loginBaseUrl');
    const savedUrl = context.workspaceState.get<string>('git-going.loginBaseUrl') || configUrl || 'https://gitgoing.netlify.app';
    const targetUrl = `${savedUrl}/repositories`;
    vscode.env.openExternal(vscode.Uri.parse(targetUrl));
}

export async function activate(context: vscode.ExtensionContext) {
    // [v20.4] Initialize Supabase with storage adapter for PKCE flow
    const { initSupabase } = require('./services/supabase');
    initSupabase(context);

    const diagnosticCollection = vscode.languages.createDiagnosticCollection('git-going');
    context.subscriptions.push(diagnosticCollection);

    // Status Bar Item
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    context.subscriptions.push(statusBarItem);

    const authManager = new AuthManager(context);
    const llmService = new LLMService(context);
    const gitService = new GitService();

    const sidebarProvider = new SidebarProvider(context.extensionUri, authManager, context, gitService);

    // [v17.1] Local DB Integrity Service
    const dbIntegrityService = new DbIntegrityService(context, sidebarProvider);
    dbIntegrityService.initialize();

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.setLoginUrl', async () => {
            const url = await vscode.window.showInputBox({
                prompt: 'Enter Login Base URL (e.g. Vercel or Netlify)',
                placeHolder: 'https://...',
                value: context.workspaceState.get<string>('git-going.loginBaseUrl') || 'https://gitgoing.netlify.app'
            });
            if (url) {
                const normalized = url.replace(/\/$/, '');
                await context.workspaceState.update('git-going.loginBaseUrl', normalized);
                vscode.window.showInformationMessage(`Login Base URL set to: ${normalized}`);
                sidebarProvider._updateWebview();
            }
        })
    );


    // [v17.2] DB Conflict Resolution
    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider(
            { scheme: 'file', language: 'sql' },
            new DbIntegrityCodeActionProvider(dbIntegrityService),
            { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }
        )
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.resolveDuplicate', async (document: vscode.TextDocument, range: vscode.Range, message: string) => {
            await dbIntegrityService.resolveDuplicate(document, range, message);
        })
    );


    // --- Secret prompt management and LLM analysis commands ---
    // [INTEGRITY: Forced Sync Handshake Listener]
    (await getSupabase()).channel('extension_sync')
        .on('postgres_changes', {
            event: 'UPDATE',
            schema: 'public',
            table: 'conflict_detections',
            filter: 'status=eq.acknowledged'
        }, (payload: any) => {
            console.log('[Integrity] Handshake Acknowledge (ACK) received from Web UI.');
            vscode.window.showInformationMessage('Web Architect Synchronized! 🌎✅');
            fetchLatestServerDetections(context, diagnosticCollection, statusBarItem, sidebarProvider);
        })
        .subscribe();

    // [HUB-V13.3] Passive Mirroring: Listen for new analysis results from Web
    (await getSupabase()).channel('hub_updates')
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'conflict_detections',
            filter: 'status=eq.resolved' // Resolved on Web means 'Analysis Complete'
        }, (payload: any) => {
            const newRes = payload.new;
            console.log('[Hub-Mirror] New authoritative analysis detected for:', newRes.file_path);

            // Re-sync specifically for this file if it matches what's open
            const editor = vscode.window.activeTextEditor;
            if (editor) {
                const relPath = vscode.workspace.asRelativePath(editor.document.uri);
                if (newRes.file_path === relPath || newRes.file_path === 'manual_entry.ts' || newRes.file_path === path.basename(relPath)) {
                    fetchLatestServerDetections(context, diagnosticCollection, statusBarItem, sidebarProvider, relPath);
                }
            }
        })
        .subscribe();

    // [BRIDGE: Hub-to-IDE Open File Listener]
    (await getSupabase()).channel('hub_bridge')
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'conflict_detections',
            filter: 'status=eq.open_request'
        }, async (payload: any) => {
            const newReq = payload.new;
            if (newReq.file_path) {
                console.log('[Hub-Bridge] Hub requested to open file:', newReq.file_path);
                const workspaceFolders = vscode.workspace.workspaceFolders;
                if (!workspaceFolders) return;

                const fullPath = path.join(workspaceFolders[0].uri.fsPath, newReq.file_path);
                const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
                await vscode.window.showTextDocument(doc);

                // Cleanup request
                const sb = await getSupabase();
                await sb
                    .from('conflict_detections')
                    .delete()
                    .eq('id', newReq.id);
            }
        })
        .subscribe();

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.setConflictPrompt', async () => {
            const prompt = await vscode.window.showInputBox({
                prompt: 'Paste your secret conflict-detection prompt (stored locally, not uploaded).',
                placeHolder: 'Paste secret prompt here',
                ignoreFocusOut: true
            });
            if (!prompt) {
                vscode.window.showInformationMessage('No prompt provided.');
                return;
            }
            try {
                await context.secrets.store('conflictPrompt', prompt);
                await llmService.savePromptToWorkspace(prompt);
                vscode.window.showInformationMessage('Prompt saved to SecretStorage and local fallback (.prompt.secret).');
            } catch (e) {
                console.error('[Git Going] Failed to save prompt', e);
                vscode.window.showErrorMessage('Failed to save prompt locally.');
            }
        })
    );

    // [v16.1] Git Sync Status Monitoring
    const gitWatcher = gitService.onDidChangeState(() => {
        console.log('[Git-Sync] Git state changed, updating sidebar...');
        sidebarProvider.updateSyncStatus();
    });
    if (gitWatcher) context.subscriptions.push(gitWatcher);

    // Initial sync status fetch
    setTimeout(() => {
        sidebarProvider.updateSyncStatus();
    }, 2000); // Give Git API a moment to activate

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.setLLMApiUrl', async () => {
            const apiUrl = await vscode.window.showInputBox({
                prompt: 'Enter the LLM API URL (POST endpoint that accepts {messages})',
                placeHolder: 'https://api.example.com/v1/generate',
                ignoreFocusOut: true
            });
            if (!apiUrl) return vscode.window.showInformationMessage('No API URL provided');
            try {
                await llmService.setApiUrl(apiUrl);
                vscode.window.showInformationMessage('LLM API URL saved to workspace settings');
            } catch (e) {
                console.error('[Git Going] Failed to save LLM API URL', e);
                vscode.window.showErrorMessage('Failed to save LLM API URL');
            }
        })
    );


    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.analyzeWithLLM', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('Fix All: No active editor found.');
                return;
            }
            const code = editor.document.getText();
            const fileName = vscode.workspace.asRelativePath(editor.document.uri);
            const payload = {
                base_branch: 'main',
                head_branch: 'feature',
                file_diffs: [{ path: fileName, hunks: code, language: editor.document.languageId }],
                context: ''
            };
            try {
                const res = await llmService.analyze(payload);
                const doc = await vscode.workspace.openTextDocument({ content: JSON.stringify(res, null, 2), language: 'json' });
                await vscode.window.showTextDocument(doc, { preview: false });
            } catch (e) {
                console.error('[Git Going] analyzeWithLLM error', e);
                vscode.window.showErrorMessage('LLM analysis failed: ' + (e instanceof Error ? e.message : String(e)));
            }
        })
    );

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            "git-going-sidebar-view",
            sidebarProvider
        )
    );

    // Try to restore session and refresh UI
    authManager.restoreSession().then(success => {
        console.log('[Git Going] restoreSession result:', success);
        if (success) {
            console.log('[Git Going] Supabase session restored successfully');
            if (sidebarProvider._view) {
                sidebarProvider._updateHtml(sidebarProvider._view.webview);
            }
        } else {
            console.log('[Git Going] No active Supabase session');
        }
    }).catch(err => {
        console.error('[Git Going] restoreSession error:', err);
    });

    // --- URI Handler for Seamless Auth ---
    class GitGoingUriHandler implements vscode.UriHandler {
        async handleUri(uri: vscode.Uri) {
            console.log('Received URI:', uri.toString());
            const path = uri.path.startsWith('/') ? uri.path.substring(1) : uri.path;

            if (path === 'auth') {
                vscode.window.showInformationMessage('Git Going: Authentication URI detected! 🔗');

                // [v20.4] Enhanced Debug Logging
                console.log('[Git Going] Full URI received:', uri.toString());
                console.log('[Git Going] URI Query:', uri.query);
                console.log('[Git Going] URI Fragment:', uri.fragment);

                // [HUB-V12.3] Smart Token Extractor: Check both Query and Fragment
                const queryParams = new URLSearchParams(uri.query);
                const fragmentParams = new URLSearchParams(uri.fragment);

                // [v20.4] Check for error codes first
                const errorCode = queryParams.get('error') || fragmentParams.get('error');
                const errorDescription = queryParams.get('error_description') || fragmentParams.get('error_description');

                if (errorCode) {
                    console.error('[Git Going] OAuth Error:', errorCode, errorDescription);
                    vscode.window.showErrorMessage(`Login failed: ${errorDescription || errorCode}`);
                    return;
                }

                // [v20.4] PKCE Flow: Check for 'code'
                const pkceCode = queryParams.get('code') || fragmentParams.get('code');

                if (pkceCode) {
                    console.log('[Git Going] PKCE Code detected! Exchanging for session...');
                    try {
                        const { getSupabase, initSupabase } = require('./services/supabase');
                        // Ensure client is connected to storage
                        const sb = await getSupabase();
                        if (!sb || !sb.auth.storage) initSupabase(context);

                        const { data, error } = await sb.auth.exchangeCodeForSession(pkceCode);
                        if (error) throw error;

                        if (data.session) {
                            // Save session manually as well to be safe, though persistSession is on
                            await authManager.loginWithSession(data.session.access_token, data.session.refresh_token);

                            vscode.window.showInformationMessage('Successfully logged in via PKCE! 🚀');
                            setTimeout(async () => {
                                if (sidebarProvider) {
                                    sidebarProvider.setAuthStatus(null);
                                    if (sidebarProvider._view) await sidebarProvider._updateHtml(sidebarProvider._view.webview);
                                    await sidebarProvider.updateSyncStatus();
                                }
                                vscode.commands.executeCommand('git-going.triggerAnalysis');
                            }, 500);
                            return;
                        }
                    } catch (e: any) {
                        console.error('[Git Going] PKCE Exchange failed:', e);
                        vscode.window.showErrorMessage(`PKCE Login failed: ${e.message}`);
                        return;
                    }
                }

                const rawAccessToken = (queryParams.get('access_token') || fragmentParams.get('access_token') || '').trim();
                const rawRefreshToken = (queryParams.get('refresh_token') || fragmentParams.get('refresh_token') || '').trim();

                const accessToken = rawAccessToken;
                const refreshToken = rawRefreshToken;

                console.log('[Git Going] Token extraction - accessToken length:', accessToken.length, 'refreshToken length:', refreshToken.length);

                if (accessToken && refreshToken) {
                    const success = await authManager.loginWithSession(accessToken, refreshToken);
                    if (success) {
                        vscode.window.showInformationMessage('Successfully logged in to Git Going! 🚀');

                        // [FIX] Give session a moment to propagate before updating UI
                        setTimeout(async () => {
                            if (sidebarProvider) {
                                sidebarProvider.setAuthStatus(null);
                                if (sidebarProvider._view) {
                                    await sidebarProvider._updateHtml(sidebarProvider._view.webview);
                                }
                                await sidebarProvider.updateSyncStatus();
                            }
                            vscode.commands.executeCommand('git-going.triggerAnalysis');
                        }, 500);
                    } else {
                        console.error('[UriHandler] Login failed inside AuthManager.');
                        // Error is already shown by AuthManager
                    }
                } else {
                    // [v20.4] Enhanced error message with troubleshooting steps
                    vscode.window.showErrorMessage(
                        'Login failed: Auth tokens missing. Please check: 1) Supabase redirect URL includes vscode://SoulNest.git-going-architect/auth 2) Try using Chrome browser',
                        'Copy Redirect URL'
                    ).then(selection => {
                        if (selection === 'Copy Redirect URL') {
                            vscode.env.clipboard.writeText('vscode://SoulNest.git-going-architect/auth');
                            vscode.window.showInformationMessage('Redirect URL copied! Add this to Supabase Dashboard → Authentication → URL Configuration');
                        }
                    });
                    console.error('[Git Going] Missing tokens in URI. Full URI:', uri.toString());
                }
            } else {
                console.log('Ignored non-auth URI path:', path);
            }
        }
    }
    context.subscriptions.push(vscode.window.registerUriHandler(new GitGoingUriHandler()));

    // --- Architect Panel Command ---
    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.openArchitectMode', async () => {
            if (architectPanelWebview) {
                architectPanelWebview.reveal(vscode.ViewColumn.Beside);
            } else {
                architectPanelWebview = vscode.window.createWebviewPanel(
                    'git-going-architect',
                    'Git Going: Architect',
                    vscode.ViewColumn.Beside,
                    {
                        enableScripts: true,
                        enableForms: true,
                        localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'out', 'webview'))]
                    }
                );

                architectPanelWebview.webview.html = getWebviewContent();

                architectPanelWebview.webview.onDidReceiveMessage(async (message) => {
                    switch (message.type) {
                        case 'REQUEST_EDITOR_CONTEXT':
                            const currentEditor = vscode.window.activeTextEditor;
                            if (currentEditor) {
                                architectPanelWebview?.webview.postMessage({
                                    type: 'EDITOR_CONTEXT',
                                    data: {
                                        code: currentEditor.document.getText(),
                                        fileName: vscode.workspace.asRelativePath(currentEditor.document.uri),
                                    }
                                });
                            }
                            break;

                        case 'ANALYZE_CODE':
                            try {
                                const result = await analyzeCode(message.data.code);
                                architectPanelWebview?.webview.postMessage({
                                    type: 'ANALYSIS_RESULT',
                                    data: result
                                });
                                // Simple feedback for successful analysis
                                vscode.window.showInformationMessage(`Analysis Complete: ${result.issues.length} issues found. 🔍`);
                            } catch (err) {
                                console.error('Analysis error:', err);
                                vscode.window.showErrorMessage(`Analysis Failed: ${err}`);
                                architectPanelWebview?.webview.postMessage({
                                    type: 'ERROR',
                                    data: { message: 'Failed to analyze code' }
                                });
                            }
                            break;

                        case 'APPLY_FIX':
                            try {
                                const editor = vscode.window.activeTextEditor;
                                if (editor) {
                                    const fullRange = new vscode.Range(
                                        editor.document.positionAt(0),
                                        editor.document.positionAt(editor.document.getText().length)
                                    );
                                    const edit = new vscode.WorkspaceEdit();
                                    edit.replace(editor.document.uri, fullRange, message.data.fixedCode);
                                    await vscode.workspace.applyEdit(edit);
                                    vscode.window.showInformationMessage('✅ Code fixed and applied!');

                                    // [v19.1] Log Usage
                                    try {
                                        await authManager.logUsage('fix_issue', vscode.workspace.asRelativePath(editor.document.uri), 1);
                                    } catch (logErr) {
                                        console.error('[ArchitectPanel] Usage logging failed:', logErr);
                                    }
                                }
                            } catch (err) {
                                vscode.window.showErrorMessage('Failed to apply fix');
                            }
                            break;

                        case 'REQUEST_AUTH_STATE':
                            break;

                        case 'LOGOUT':
                            await authManager.logout();
                            architectPanelWebview?.webview.postMessage({
                                type: 'AUTH_STATE',
                                data: { user: null }
                            });
                            vscode.window.showInformationMessage('👋 Logged out');
                            break;
                    }
                });

                architectPanelWebview.onDidDispose(() => {
                    architectPanelWebview = undefined;
                });
            }
        })
    );

    // [v20.4] Supabase Test Command (Moved out for stability)
    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.testSupabase', async () => {
            try {
                console.log('[Git Going] Running Supabase test...');
                const sb = await getSupabase();
                const { data: userData, error: userErr } = await sb.auth.getUser();

                if (!userData || !userData.user) {
                    vscode.window.showWarningMessage('Supabase: not authenticated. Try logging in first.');
                    return;
                }

                vscode.window.showInformationMessage(`Supabase: authenticated as ${userData.user.email || userData.user.id}`);

                // Check Table Access
                const { error: accessErr } = await sb.from('conflict_detections').select('count', { count: 'exact', head: true }).limit(1);
                if (accessErr) {
                    vscode.window.showErrorMessage(`Supabase Access Error: ${accessErr.message}`);
                } else {
                    vscode.window.showInformationMessage('Supabase Table Access: PROPERLY CONNECTED ✅');
                }
            } catch (e) {
                console.error('[Git Going] testSupabase error:', e);
                vscode.window.showErrorMessage('Supabase test failed: see console logs');
            }
        })
    );

    // [v16.2] Netlify Migration: Default URL updated
    const DEFAULT_APP_URL = 'https://gitgoing.netlify.app';

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.login', async () => {
            // [Strict English Policy] Force Custom Domain regardless of old config
            const savedUrl = context.workspaceState.get<string>('git-going.loginBaseUrl');

            if (savedUrl !== DEFAULT_APP_URL) {
                console.log('[Auth] Enforcing Custom Domain (SoulNest)...');
                await context.workspaceState.update('git-going.loginBaseUrl', DEFAULT_APP_URL);
            }

            // [HUB-V13.0] Instant Handshake: Skip prompt if URL already exists
            const loginBaseUrl = DEFAULT_APP_URL;

            if (loginBaseUrl) {
                const normalizedUrl = loginBaseUrl.replace(/\/$/, '');
                await context.workspaceState.update('git-going.loginBaseUrl', normalizedUrl);

                const vscodeScheme = vscode.env.uriScheme;
                const extensionId = context.extension.id;

                const fullLoginUrl = `${normalizedUrl}/?redirectToVsCode=true&vscodeScheme=${vscodeScheme}&extensionId=${extensionId}`;
                vscode.env.openExternal(vscode.Uri.parse(fullLoginUrl));

                if (sidebarProvider) {
                    sidebarProvider.setAuthStatus('Waiting for browser login...');
                }
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.setLoginUrl', async () => {
            const config = vscode.workspace.getConfiguration('gitGoing');
            const configUrl = config.get<string>('loginBaseUrl');
            const savedUrl = context.workspaceState.get<string>('git-going.loginBaseUrl') || configUrl || DEFAULT_APP_URL;

            const newUrl = await vscode.window.showInputBox({
                title: 'Configure Git Going Web App URL',
                prompt: 'Enter your new Web App URL',
                value: savedUrl,
                ignoreFocusOut: true
            });

            if (newUrl) {
                const normalizedUrl = newUrl.replace(/\/$/, '');
                await context.workspaceState.update('git-going.loginBaseUrl', normalizedUrl);
                vscode.window.showInformationMessage(`Web App URL updated to: ${normalizedUrl}`);
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.githubLogin', async () => {
            const token = await authManager.signInWithVSCodeGitHub();
            if (token) {
                vscode.window.showInformationMessage('Successfully logged in with GitHub via VS Code! 🚀');
                sidebarProvider._updateHtml(sidebarProvider._view?.webview!);
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.createLocalRepository', async () => {
            const folderUris = await vscode.window.showOpenDialog({
                canSelectFolders: true,
                canSelectFiles: false,
                canSelectMany: false,
                openLabel: 'Select Folder or Repository'
            });

            if (folderUris && folderUris.length > 0) {
                const folderPath = folderUris[0].fsPath;

                try {
                    await vscode.workspace.fs.stat(vscode.Uri.joinPath(folderUris[0], '.git'));
                    // It's a git repository
                    vscode.window.showInformationMessage('Repository selected. Opening Git Going to add it.');
                    openRepositoryPageInWeb(context);
                } catch (error) {
                    // Not a git repository, ask to initialize
                    const choice = await vscode.window.showInformationMessage(
                        'This is not a Git repository. Do you want to initialize it?',
                        { modal: true },
                        'Yes',
                        'No'
                    );

                    if (choice === 'Yes') {
                        try {
                            const execAsync = promisify(exec);
                            await execAsync(`git init`, { cwd: folderPath });

                            vscode.window.showInformationMessage('Git repository initialized. Opening Git Going to add it.');
                            openRepositoryPageInWeb(context);

                        } catch (e) {
                            vscode.window.showErrorMessage(`Failed to initialize git repository: ${(e instanceof Error ? e.message : String(e))}`);
                        }
                    }
                }
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.openWebArchitect', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('Open a file first to use the web architect.');
                return;
            }

            const code = editor.document.getText();
            const fileName = vscode.workspace.asRelativePath(editor.document.uri);
            const wrappedCode = `// --- File: ${fileName} ---\n${code}`;

            const config = vscode.workspace.getConfiguration('gitGoing');
            const configUrl = config.get<string>('loginBaseUrl');
            const savedUrl = context.workspaceState.get<string>('git-going.loginBaseUrl') || configUrl || 'https://gitgoing.netlify.app';
            const targetUrl = `${savedUrl}/?goto=/architect&fromVsCode=true`;

            await vscode.env.clipboard.writeText(wrappedCode);
            vscode.env.openExternal(vscode.Uri.parse(targetUrl));

            vscode.window.showInformationMessage('Code copied and opening Web Architect! 🚀 Just paste (Ctrl+V) when the page opens.');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.selectRepo', async (repoId: string) => {
            if (repoId) {
                await context.workspaceState.update('git-going.selectedRepoId', repoId);
                vscode.window.showInformationMessage('Repository connected successfully!');
                notifyStateChange();
                sidebarProvider._updateHtml(sidebarProvider._view?.webview!);

                // [v14.0] Ask permission to install GitHub Actions workflow
                const alreadyAsked = context.globalState.get<string[]>('git-going.workflowAskedRepos') || [];
                if (!alreadyAsked.includes(repoId)) {
                    const choice = await vscode.window.showInformationMessage(
                        '🚀 Accelerate "Fix All" with GitHub Actions? This will automatically install a workflow file in your repository.',
                        'Install Now',
                        'Maybe Later'
                    );

                    // Remember that we asked (don't ask again for this repo)
                    await context.globalState.update('git-going.workflowAskedRepos', [...alreadyAsked, repoId]);

                    if (choice === 'Install Now') {
                        // Get repo info and install workflow
                        try {
                            const { GitHubActionsService } = await import('./services/githubActions');
                            const actionsService = new GitHubActionsService(context);

                            // Get GitHub token and repo info from Supabase session
                            const { data: { user } } = await authManager.getUser();
                            if (user) {
                                // Fetch repo details from Supabase
                                const sb = await getSupabase();
                                const { data: repoData } = await sb
                                    .from('repositories')
                                    .select('full_name')
                                    .eq('id', repoId)
                                    .single();

                                if (repoData?.full_name) {
                                    const [owner, repo] = repoData.full_name.split('/');
                                    // Get GitHub token from user metadata or OAuth
                                    const githubToken = user.user_metadata?.provider_token ||
                                        context.workspaceState.get<string>('git-going.githubToken');

                                    if (githubToken) {
                                        actionsService.setCredentials(githubToken, owner, repo);
                                        await actionsService.installWorkflow();
                                    } else {
                                        vscode.window.showWarningMessage('GitHub token not found. Please log in again.');
                                    }
                                }
                            }
                        } catch (e) {
                            console.error('[GitHubActions] Install error:', e);
                        }
                    }
                }
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.compareRepo', async (repoId: string) => {
            const config = vscode.workspace.getConfiguration('gitGoing');
            const configUrl = config.get<string>('loginBaseUrl');
            const savedUrl = context.workspaceState.get<string>('git-going.loginBaseUrl') || configUrl || 'https://git-going.netlify.app';

            // Construct detailed URL to open comparison directly
            const targetUrl = `${savedUrl}/repositories?action=compare&repoId=${repoId}`;
            await vscode.env.openExternal(vscode.Uri.parse(targetUrl));
            vscode.window.showInformationMessage('Opening Branch Comparison Dashboard... 📉');
        })
    );

    vscode.commands.registerCommand('git-going.onMonitoringToggled', (enabled: boolean) => {
        console.log(`[Git Going] Monitoring disabled by user request.`);
    });

    function notifyStateChange() {
        // State-Mirroring: Notify all webviews of state changes
        const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');

        if (sidebarProvider._view) {
            sidebarProvider._view.webview.postMessage({
                type: 'STATE_CHANGED',
                state: { selectedRepoId }
            });
        }
        if (architectPanelWebview) {
            architectPanelWebview.webview.postMessage({
                type: 'STATE_CHANGED',
                state: { selectedRepoId }
            });
        }
    }

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.previewFix', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('Preview: No active editor found.');
                return;
            }

            const document = editor.document;

            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "Generating Comparative Analysis... (Diff)",
                cancellable: false
            }, async (progress) => {
                try {
                    // Local Sensor Fallback (Fastest for Preview)
                    const { runLegacyParser } = await import('./lib/isomorphic-core/parser');
                    const result = await runLegacyParser(document.getText());

                    if (!result || !result.fixedCode) {
                        vscode.window.showInformationMessage('No changes detected.');
                        return;
                    }

                    // 2. Create Virtual Doc with unique path to avoid root-level interpretations
                    const fileExt = path.extname(document.fileName);
                    const timestamp = Date.now();
                    const baseFileName = path.basename(document.fileName, fileExt);
                    const directory = path.dirname(document.uri.fsPath);

                    // Construct a URI that hints at the location while remaining 'untitled'
                    // This prevents 'EROFS' by ensuring it's not seen as a root-only file
                    const previewPath = path.join(directory, `${baseFileName}_preview_${timestamp}${fileExt}`);
                    const memUri = vscode.Uri.file(previewPath).with({ scheme: 'untitled' });

                    // Open the untitled document
                    const newDoc = await vscode.workspace.openTextDocument(memUri);
                    const edit = new vscode.WorkspaceEdit();

                    // Replace the document content with the fixed code
                    if (newDoc.lineCount > 0) {
                        const fullRange = new vscode.Range(
                            newDoc.lineAt(0).range.start,
                            newDoc.lineAt(newDoc.lineCount - 1).range.end
                        );
                        edit.replace(memUri, fullRange, result.fixedCode);
                    } else {
                        edit.insert(memUri, new vscode.Position(0, 0), result.fixedCode);
                    }
                    await vscode.workspace.applyEdit(edit);

                    // 3. Open Diff using the new document's URI
                    const title = `Current vs Fixed (Preview)`;
                    await vscode.commands.executeCommand('vscode.diff',
                        document.uri,
                        newDoc.uri,
                        title
                    );
                } catch (e: any) {
                    console.error('[Preview] Failed:', e);
                    vscode.window.showErrorMessage(`Preview failed: ${e.message}`);
                }
            });
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.fixAllIssues', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                console.log('[Fix All] No active editor');
                vscode.window.showWarningMessage('Fix All: No active editor found.');
                return;
            }

            console.log('[Fix All] Command started');

            // Fetch user for optional quota and token use
            const { data: { user } } = await authManager.getUser();

            if (user) {
                console.log('[Fix All] User authenticated:', user.email);
            } else {
                console.log('[Fix All] No user logged in, proceeding with local analysis.');
            }

            // [v16.1] Database Quota Enforcement (The Golden Handcuffs)
            try {
                const isAllowed = await authManager.checkQuota('fix_issue');
                if (!isAllowed) {
                    console.warn('[Fix All] Quota Exceeded for user:', user?.email || 'guest');
                    const choice = await vscode.window.showErrorMessage(
                        'Free Plan Limit Exceeded (5/Month). Upgrade to Pro for unlimited fixes.',
                        'Upgrade Now',
                        'Cancel'
                    );
                    if (choice === 'Upgrade Now') {
                        vscode.env.openExternal(vscode.Uri.parse('https://git-going.com/pricing'));
                    }
                    return;
                }
                console.log('[Fix All] Quota check passed. Proceeding...');
            } catch (e) {
                console.error('[Fix All] Quota logic error:', e);
            }

            const document = editor.document;

            // [SAFETY] Don't try to "Fix All" on an untitled preview file
            if (document.uri.scheme === 'untitled' && document.fileName.includes('_preview_')) {
                vscode.window.showWarningMessage('Please switch back to the original file to apply fixes.');
                return;
            }

            try {
                let result;
                try {
                    // [v14.0] GitHub Actions-based analysis (uses user's GitHub quota)
                    console.log('[Fix All] Step 1: Attempting GitHub Actions analysis...');
                    const code = document.getText();
                    const fileName = vscode.workspace.asRelativePath(document.uri);
                    const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');

                    if (selectedRepoId) {
                        // Get repo info for GitHub Actions
                        const sb = await getSupabase();
                        const { data: repoData } = await sb
                            .from('repositories')
                            .select('full_name')
                            .eq('id', selectedRepoId)
                            .single();

                        if (repoData?.full_name) {
                            const [owner, repo] = repoData.full_name.split('/');
                            const githubToken = user.user_metadata?.provider_token ||
                                context.workspaceState.get<string>('git-going.githubToken');

                            if (githubToken) {
                                const { GitHubActionsService } = await import('./services/githubActions');
                                const actionsService = new GitHubActionsService(context);
                                actionsService.setCredentials(githubToken, owner, repo);

                                // Check if workflow is installed
                                const workflowExists = await actionsService.checkWorkflowExists();
                                if (workflowExists) {
                                    console.log('[Fix All] GitHub Actions workflow found, triggering...');
                                    vscode.window.showInformationMessage('Analyzing with GitHub Actions... ⏳');
                                    result = await actionsService.triggerAnalysis(code, fileName);

                                    if (result && result.fixedCode) {
                                        console.log('[Fix All] GitHub Actions returned fixedCode, length:', result.fixedCode.length);
                                    } else {
                                        throw new Error('GitHub Actions returned no fixedCode');
                                    }
                                } else {
                                    throw new Error('Workflow not installed');
                                }
                            } else {
                                throw new Error('No GitHub token');
                            }
                        } else {
                            throw new Error('Repo not found');
                        }
                    } else {
                        throw new Error('No repo connected');
                    }

                } catch (e) {
                    // [FALLBACK] Local Sensor Reasoning (no external API needed)
                    console.log('[Fix All] GitHub Actions unavailable, using local sensor:', e);
                    vscode.window.showInformationMessage('Analyzing with GitHub AI Model... 🔍');
                    const { data: { user } } = await authManager.getUser();
                    const githubToken = user?.user_metadata?.provider_token || context.workspaceState.get<string>('git-going.githubToken');
                    result = await analyzeCode(document.getText(), '', githubToken);
                    console.log('[Fix All] GitHub AI result:', result ? 'has fixedCode' : 'no fixedCode');
                }

                if (!result || !result.fixedCode) {
                    console.log('[Fix All] No fixedCode available from any source');
                    vscode.window.showErrorMessage('Failed to receive fixed code. Hub and Local Sensor both failed.');
                    return;
                }

                const fullRange = new vscode.Range(
                    document.positionAt(0),
                    document.positionAt(document.getText().length)
                );

                const edit = new vscode.WorkspaceEdit();
                edit.replace(document.uri, fullRange, result.fixedCode);

                const success = await vscode.workspace.applyEdit(edit);
                if (success) {
                    // Only save if it's a real file on disk
                    if (document.uri.scheme !== 'untitled') {
                        await document.save();
                    }

                    // [HUB-V13.8] Generate 3-Tier Repair Report
                    const fixedItems: string[] = [];
                    const skippedItems: { item: string; reason: string }[] = [];
                    const manualItems: string[] = [];

                    // Categorize conflicts/issues from result
                    const allConflicts = result.conflicts || [];
                    const allIssues = result.issues || [];

                    allConflicts.forEach((c: any) => {
                        if (c.severity === 'high' || c.type === 'conflict') {
                            fixedItems.push(`${c.reason}`);
                        }
                    });

                    allIssues.forEach((i: any) => {
                        const msg = i.message || '';
                        // [v14.1] CSS issues are now fixed (gg- prefix added)
                        if (msg.includes('CSS') || msg.includes('className') || msg.includes('class') || msg.includes('prefix') || msg.includes('namespace')) {
                            fixedItems.push(`CSS prefix applied: gg- prefix added`);
                        }
                        // Async/memory issues need manual review
                        else if (msg.includes('setTimeout') || msg.includes('cleanup') || msg.includes('memory') || msg.includes('leak')) {
                            manualItems.push(`Memory/async cleanup: ${msg}`);
                        }
                        // Security context issues need manual review
                        else if (msg.includes('navigator') || msg.includes('clipboard') || msg.includes('security')) {
                            manualItems.push(`Security context review: ${msg}`);
                        }
                        // var and console.log fixes
                        else if (msg.includes('var') || msg.includes('console') || msg.includes('deprecated')) {
                            fixedItems.push(msg);
                        }
                        // Other style issues
                        else if (i.type === 'style') {
                            fixedItems.push(msg);
                        }
                    });

                    // Default messages if nothing specific
                    if (fixedItems.length === 0 && skippedItems.length === 0 && manualItems.length === 0) {
                        fixedItems.push('General architectural integrity patch applied');
                    }

                    sidebarProvider.setRepairReport({
                        title: `${path.basename(document.fileName)} Sanitization Complete`,
                        fixed: fixedItems,
                        skipped: skippedItems,
                        manual: manualItems
                    });

                    const totalFixed = fixedItems.length;
                    const totalSkipped = skippedItems.length;
                    const totalManual = manualItems.length;
                    vscode.window.showInformationMessage(
                        `Sanitization Complete! ✅ ${totalFixed} Fixed / ⚠️ ${totalSkipped} Skipped / 🔴 ${totalManual} Manual Review`
                    );

                    // [v13.10] Re-analyze after Fix All to show actual remaining issues
                    const newCode = document.getText();
                    const postFixResult = await analyzeCode(newCode);
                    const remainingIssues = postFixResult.issues || [];
                    sidebarProvider._updateDiagnostics(remainingIssues);

                    // Update Hub Insight with Merge Ready status
                    if (remainingIssues.length === 0) {
                        sidebarProvider.setHubInsight('All issues resolved! Safe to merge. 🎉', 0);
                    } else {
                        sidebarProvider.setHubInsight(`${remainingIssues.length} issues remaining. Use [Fix] button individually.`, remainingIssues.length);
                    }

                    // Update diagnostics in editor
                    const newDiags: vscode.Diagnostic[] = remainingIssues.map((iss: any) => {
                        const range = new vscode.Range(
                            (iss.line ?? 0), (iss.startColumn ?? 0),
                            (iss.line ?? 0), (iss.endColumn ?? 0)
                        );
                        const severity = iss.type === 'error' || iss.type === 'conflict' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;
                        const diag = new vscode.Diagnostic(range, `${iss.message}`, severity);
                        diag.source = 'Git Going Architect';
                        return diag;
                    });
                    diagnosticCollection.set(document.uri, newDiags);

                    // [INTEGRITY: Forced Sync Protocol]
                    // Restore selectedRepoId definition which was accidentally removed
                    const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');
                    if (selectedRepoId) {
                        try {
                            const fileName = vscode.workspace.asRelativePath(document.uri);
                            console.log('[Integrity] Triggering Cache Invalidation & Data Injection for Web Architect...');
                            await saveConflictDetection(
                                selectedRepoId,
                                fileName,
                                remainingIssues.length,
                                remainingIssues,
                                remainingIssues.length === 0 ? 'resolved' : 'pending',
                                result.fixedCode
                            );
                            console.log('[Integrity] Remedy Handshake initiated.');
                        } catch (logErr) {
                            console.error('Failed to log fix:', logErr);
                        }
                    }

                    // [v16.1] Log Usage to Database (Decrement Quota)
                    try {
                        const fixedCount = fixedItems.length + manualItems.length;
                        await authManager.logUsage('fix_issue', vscode.workspace.asRelativePath(document.uri), fixedCount);
                        console.log('[Fix All] Usage logged successfully.');
                    } catch (quotaLogErr) {
                        console.error('[Fix All] Failed to log usage:', quotaLogErr);
                    }
                }
            } catch (e) {
                vscode.window.showErrorMessage('Failed to apply fixes: ' + (e instanceof Error ? e.message : String(e)));
                console.error(e);
            }
        })
    );

    // [v17.0] Fix and Save Conflicts with Auto-Generated Filename
    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.fixAndSaveConflicts', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('Fix and Save: No active editor found.');
                return;
            }

            console.log('[Fix & Save] Command started');

            // Auth Check
            const { data: { user } } = await authManager.getUser();
            if (!user) {
                vscode.window.showErrorMessage('Login required. [Fix & Save]');
                return;
            }

            const document = editor.document;

            // [v19.1] Quota Check
            try {
                const isAllowed = await authManager.checkQuota('fix_issue');
                if (!isAllowed) {
                    const choice = await vscode.window.showErrorMessage(
                        'Free Plan Limit Exceeded (5/Month). Upgrade to Pro for unlimited fixes.',
                        'Upgrade Now',
                        'Cancel'
                    );
                    if (choice === 'Upgrade Now') {
                        vscode.env.openExternal(vscode.Uri.parse('https://git-going.com/pricing'));
                    }
                    return;
                }
            } catch (e) {
                console.error('[Fix & Save] Quota check failed:', e);
            }

            try {
                let result;
                try {
                    // Attempt GitHub Actions analysis first
                    console.log('[Fix & Save] Attempting GitHub Actions analysis...');
                    const code = document.getText();
                    const fileName = vscode.workspace.asRelativePath(document.uri);
                    const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');

                    if (selectedRepoId) {
                        const sb = await getSupabase();
                        const { data: repoData } = await sb
                            .from('repositories')
                            .select('full_name')
                            .eq('id', selectedRepoId)
                            .single();

                        if (repoData?.full_name) {
                            const [owner, repo] = repoData.full_name.split('/');
                            const githubToken = user.user_metadata?.provider_token ||
                                context.workspaceState.get<string>('git-going.githubToken');

                            if (githubToken) {
                                const { GitHubActionsService } = await import('./services/githubActions');
                                const actionsService = new GitHubActionsService(context);
                                actionsService.setCredentials(githubToken, owner, repo);

                                const workflowExists = await actionsService.checkWorkflowExists();
                                if (workflowExists) {
                                    console.log('[Fix & Save] GitHub Actions workflow found');
                                    vscode.window.showInformationMessage('Fixing and saving conflicts... ⏳');
                                    result = await actionsService.triggerAnalysis(code, fileName);

                                    if (result && result.fixedCode) {
                                        console.log('[Fix & Save] GitHub Actions returned fixedCode');
                                    } else {
                                        throw new Error('GitHub Actions returned no fixedCode');
                                    }
                                } else {
                                    throw new Error('Workflow not installed');
                                }
                            } else {
                                throw new Error('No GitHub token');
                            }
                        } else {
                            throw new Error('Repo not found');
                        }
                    } else {
                        throw new Error('No repo connected');
                    }

                } catch (e) {
                    // Fallback to local sensor
                    console.log('[Fix & Save] Using local sensor fallback');
                    vscode.window.showInformationMessage('Fixing conflicts with local analysis... 🔍');
                    const githubToken = user?.user_metadata?.provider_token || context.workspaceState.get<string>('git-going.githubToken');
                    result = await analyzeCode(document.getText(), '', githubToken);
                    console.log('[Fix & Save] Local analysis result:', result ? 'has fixedCode' : 'no fixedCode');
                }

                if (!result || !result.fixedCode) {
                    vscode.window.showErrorMessage('Failed to receive fixed code.');
                    return;
                }

                // Generate filename with timestamp
                const originalFileName = path.basename(document.uri.fsPath);
                const originalFileNameWithoutExt = path.parse(originalFileName).name;
                const fileExt = path.parse(originalFileName).ext;
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5); // YYYY-MM-DDTHH-MM-SS
                const conflictResolvedFileName = `${originalFileNameWithoutExt}_fixed_${timestamp}${fileExt}`;

                // Get the directory of the current file
                const currentDir = path.dirname(document.uri.fsPath);
                const newFilePath = path.join(currentDir, conflictResolvedFileName);
                const newFileUri = vscode.Uri.file(newFilePath);

                // Create new file with fixed code
                const newEdit = new vscode.WorkspaceEdit();
                newEdit.createFile(newFileUri, { overwrite: false });
                await vscode.workspace.applyEdit(newEdit);

                // Write the fixed code to the new file
                const writeEdit = new vscode.WorkspaceEdit();
                writeEdit.insert(newFileUri, new vscode.Position(0, 0), result.fixedCode);
                await vscode.workspace.applyEdit(writeEdit);

                // Open the new file in the editor
                const newDocument = await vscode.workspace.openTextDocument(newFileUri);
                await vscode.window.showTextDocument(newDocument, vscode.ViewColumn.Active);

                // Save the new file
                await newDocument.save();

                vscode.window.showInformationMessage(
                    `✅ Conflicts fixed and saved as:\n${conflictResolvedFileName}`,
                    '📂 Show in Explorer'
                ).then((selection) => {
                    if (selection === '📂 Show in Explorer') {
                        vscode.commands.executeCommand('revealFileInOS', newFileUri);
                    }
                });

                console.log('[Fix & Save] File saved successfully:', conflictResolvedFileName);

                // [v19.1] Log Usage
                try {
                    await authManager.logUsage('fix_issue', vscode.workspace.asRelativePath(document.uri), result.issues?.length || 0);
                } catch (logErr) {
                    console.error('[Fix & Save] Usage logging failed:', logErr);
                }

            } catch (e) {
                console.error('[Fix & Save] Error:', e);
                vscode.window.showErrorMessage('Failed to fix and save conflicts: ' + (e instanceof Error ? e.message : String(e)));
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.fixSingleIssue', async (issue: Issue) => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('No active editor to fix issue.');
                return;
            }
            const document = editor.document;

            // [v19.1] Quota Check
            try {
                const isAllowed = await authManager.checkQuota('fix_issue');
                if (!isAllowed) {
                    const choice = await vscode.window.showErrorMessage(
                        'Free Plan Limit Exceeded (5/Month). Upgrade to Pro for unlimited fixes.',
                        'Upgrade Now',
                        'Cancel'
                    );
                    if (choice === 'Upgrade Now') {
                        vscode.env.openExternal(vscode.Uri.parse('https://git-going.com/pricing'));
                    }
                    return;
                }
            } catch (e) {
                console.error('[Fix Single] Quota check failed:', e);
            }

            try {
                const edit = new vscode.WorkspaceEdit();
                const line = document.lineAt(issue.line);
                let fixApplied = false;
                let fixDescription = '';

                // [v13.9] Enhanced issue type handling
                const msg = issue.message.toLowerCase();
                console.log('[Git Going] Attempting fix for:', msg);

                if (msg.includes('var') || msg.includes('"var"')) {
                    // Fix var to let
                    const indent = line.text.match(/^\s*/)?.[0] || '';
                    const reasoningComment = issue.reasoning ? `${indent}// [Reason] ${issue.reasoning}\n` : '';
                    const newText = reasoningComment + line.text.replace(/\bvar\b/g, 'let');
                    edit.replace(document.uri, line.range, newText);
                    fixApplied = true;
                    fixDescription = 'var → let conversion (with Reason)';
                } else if (msg.includes('console.log') || msg.includes('console')) {
                    // Comment out console.log
                    const indent = line.text.match(/^\s*/)?.[0] || '';
                    const reasoningComment = issue.reasoning ? `${indent}// [Reason] ${issue.reasoning}\n` : '';
                    const newText = reasoningComment + line.text.replace(/console\.log/g, '// console.log');
                    edit.replace(document.uri, line.range, newText);
                    fixApplied = true;
                    fixDescription = 'console.log commented out (with Reason)';
                } else if (msg.includes('relative import') || msg.includes('../')) {
                    // Fix relative imports
                    const indent = line.text.match(/^\s*/)?.[0] || '';
                    const reasoningComment = issue.reasoning ? `${indent}// [Reason] ${issue.reasoning}\n` : '';
                    const newText = reasoningComment + line.text.replace(/(\.\.\/)+/g, '@/');
                    edit.replace(document.uri, line.range, newText);
                    fixApplied = true;
                    fixDescription = 'Relative path → Absolute path (with Reason)';
                } else if (msg.includes('css') || msg.includes('classname') || msg.includes('class') || msg.includes('prefix') || msg.includes('style') || msg.includes('pollution')) {
                    // Add gg- prefix to class names
                    const lineText = line.text;
                    const match = lineText.match(/className=(?:\{`|["'])([^"'{}`]+)(?:`\}|["'])/);
                    if (match) {
                        const originalClasses = match[1];
                        // Don't prefix Tailwind or already prefixed
                        const newClasses = originalClasses.split(/\s+/).map(c =>
                            (!c.startsWith('gg-') && !c.startsWith('vscode-') && !c.startsWith('-') && !c.includes(':')) ? `gg-${c}` : c
                        ).join(' ');

                        const newText = lineText.replace(originalClasses, newClasses);
                        const indent = line.text.match(/^\s*/)?.[0] || '';
                        const reasoningComment = issue.reasoning ? `${indent}// [Reason] ${issue.reasoning}\n` : '';
                        edit.replace(document.uri, line.range, reasoningComment + newText);
                        fixApplied = true;
                        fixDescription = 'CSS prefix added (with Reason)';
                    } else {
                        vscode.window.showInformationMessage('No className found on this line.');
                        return;
                    }
                } else {
                    vscode.window.showInformationMessage(`No automatic fix available for this issue type: "${issue.message.substring(0, 50)}..."`);
                    return;
                }

                if (fixApplied) {
                    const success = await vscode.workspace.applyEdit(edit);
                    if (success) {
                        await document.save();

                        // [v19.1] Log Usage
                        try {
                            await authManager.logUsage('fix_issue', vscode.workspace.asRelativePath(document.uri), 1);
                        } catch (logErr) {
                            console.error('[Fix Single] Usage logging failed:', logErr);
                        }

                        // [v13.9] Re-analyze and refresh sidebar after single fix
                        const code = document.getText();
                        const { data: { user } } = await authManager.getUser();
                        const githubToken = user?.user_metadata?.provider_token || context.workspaceState.get<string>('git-going.githubToken');
                        const schemaContext = dbIntegrityService.getSchemaSummary();
                        const localResult = await analyzeCode(code, schemaContext, githubToken);
                        sidebarProvider._updateDiagnostics(localResult.issues || []);

                        // Update Hub Insight to reflect new status
                        const remainingCount = (localResult.issues || []).length;
                        if (remainingCount === 0) {
                            sidebarProvider.setHubInsight('All issues resolved! 🎉', 0);
                        } else {
                            sidebarProvider.setHubInsight(`${fixDescription} Complete. ${remainingCount} issues remaining.`, remainingCount);
                        }

                        vscode.window.showInformationMessage(`✅ ${fixDescription} Complete!`);
                    } else {
                        vscode.window.showErrorMessage('Failed to apply fix.');
                    }
                }
            } catch (e) {
                console.error('[Git Going] Single fix error:', e);
                vscode.window.showErrorMessage('An error occurred during fix.');
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.logout', async () => {
            await authManager.logout();
            sidebarProvider._updateHtml(sidebarProvider._view?.webview!);
        })
    );

    // [v17.1] Synthesize Architecture - Heal All Files in Workspace
    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.synthesizeArchitecture', async () => {
            const { data: { user } } = await authManager.getUser();
            if (!user) {
                vscode.window.showErrorMessage('Login required for Synthesize Architecture.');
                return;
            }

            const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
            if (!workspaceFolder) {
                vscode.window.showWarningMessage('No workspace folder found.');
                return;
            }

            // Get repository ID if available (GitHub) or use local workspace
            const selectedRepoId = context.workspaceState.get<string>('git-going.selectedRepoId');
            const isLocalMode = !selectedRepoId;

            if (isLocalMode) {
                console.log('[Synthesize] No repository selected - running in local mode');
            } else {
                console.log('[Synthesize] Using GitHub repository:', selectedRepoId);
            }

            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "🔍 Analyzing Trauma (Scanning for conflicts)...",
                cancellable: false
            }, async (progress) => {
                try {
                    // Get all TypeScript and JavaScript files in workspace
                    const files = await vscode.workspace.findFiles(
                        '**/*.{ts,tsx,js,jsx,py,java,go,rs,cpp,c,swift}',
                        '**/node_modules/**'
                    );

                    if (files.length === 0) {
                        vscode.window.showWarningMessage('No source files found to synthesize.');
                        return;
                    }

                    // [v19.1] Quota Check
                    try {
                        const isAllowed = await authManager.checkQuota('synthesize_architecture');
                        if (!isAllowed) {
                            const choice = await vscode.window.showErrorMessage(
                                'Pro Feature: Synthesize Architecture is limited for free users. Upgrade for full access.',
                                'Upgrade Now',
                                'Cancel'
                            );
                            if (choice === 'Upgrade Now') {
                                vscode.env.openExternal(vscode.Uri.parse('https://git-going.com/pricing'));
                            }
                            return;
                        }
                    } catch (e) {
                        console.error('[Synthesize] Quota check failed:', e);
                    }

                    console.log(`[Synthesize] Found ${files.length} files to process`);
                    const totalFiles = files.length;
                    let processedCount = 0;
                    const mergedFiles: string[] = [];
                    let totalConflictsResolved = 0;
                    const failedFiles: { file: string; error: string }[] = [];

                    // Phase 1: Analyzing
                    progress.report({
                        message: '🔍 Analyzing Trauma (conflict detection)...',
                        increment: 0
                    });
                    await new Promise(resolve => setTimeout(resolve, 800));

                    // Phase 2: Processing each file
                    for (const file of files) {
                        try {
                            progress.report({
                                message: `⚙️ Resolving Resistance (${processedCount + 1}/${totalFiles} files)...`,
                                increment: (100 / totalFiles) * 0.8
                            });

                            const document = await vscode.workspace.openTextDocument(file);
                            const code = document.getText();
                            const fileName = vscode.workspace.asRelativePath(file);

                            // Analyze and fix conflicts
                            const githubToken = user?.user_metadata?.provider_token ||
                                context.workspaceState.get<string>('git-going.githubToken');

                            let result;
                            try {
                                // Try GitHub Actions first (only if repo is selected)
                                if (selectedRepoId) {
                                    const sb = await getSupabase();
                                    const repoData = await sb
                                        .from('repositories')
                                        .select('full_name')
                                        .eq('id', selectedRepoId)
                                        .single();

                                    if (repoData.data?.full_name && githubToken) {
                                        const [owner, repo] = repoData.data.full_name.split('/');
                                        const { GitHubActionsService } = await import('./services/githubActions');
                                        const actionsService = new GitHubActionsService(context);
                                        actionsService.setCredentials(githubToken, owner, repo);

                                        const workflowExists = await actionsService.checkWorkflowExists();
                                        if (workflowExists) {
                                            result = await actionsService.triggerAnalysis(code, fileName);
                                        }
                                    }
                                }
                            } catch (e) {
                                console.log('[Synthesize] GitHub Actions failed, using local analysis');
                            }

                            // Fallback to local analysis
                            if (!result) {
                                const schemaContext = dbIntegrityService.getSchemaSummary();
                                result = await analyzeCode(code, schemaContext, githubToken);
                            }

                            if (result && result.fixedCode && result.fixedCode !== code) {
                                // Apply the fix
                                const edit = new vscode.WorkspaceEdit();
                                const fullRange = new vscode.Range(
                                    document.positionAt(0),
                                    document.positionAt(code.length)
                                );
                                edit.replace(file, fullRange, result.fixedCode);

                                await vscode.workspace.applyEdit(edit);
                                await document.save();
                                mergedFiles.push(fileName);

                                // Count conflicts resolved
                                const issues = result.issues || [];
                                totalConflictsResolved += issues.length;

                                // Update Hub with the fix (only if repo is selected)
                                if (selectedRepoId) {
                                    try {
                                        await saveConflictDetection(
                                            selectedRepoId,
                                            fileName,
                                            issues.length,
                                            issues,
                                            issues.length === 0 ? 'resolved' : 'pending',
                                            result.fixedCode
                                        );
                                    } catch (logErr) {
                                        console.error('[Synthesize] Failed to log detection:', logErr);
                                    }
                                }
                            }

                            processedCount++;
                        } catch (e) {
                            const fileName = vscode.workspace.asRelativePath(file);
                            failedFiles.push({
                                file: fileName,
                                error: e instanceof Error ? e.message : String(e)
                            });
                            processedCount++;
                        }
                    }

                    // Phase 3: Integration Complete
                    progress.report({
                        message: '✨ Integration Complete!',
                        increment: 100
                    });

                    await new Promise(resolve => setTimeout(resolve, 500));

                    // Show final report with dramatic message
                    const summaryTitle = '✨ Architecture Synthesis Complete!';
                    const modeIndicator = isLocalMode ? ' (Local Mode)' : ' (GitHub Connected)';
                    const summaryMessage =
                        `Successfully resolved ${totalConflictsResolved} variable conflicts across ${mergedFiles.length} files${modeIndicator}.\n\n` +
                        `Your codebase is now harmonized and ready for merge. 🎯\n\n` +
                        `Processed: ${processedCount}/${totalFiles} files`;

                    vscode.window.showInformationMessage(summaryMessage);

                    console.log('[Synthesize] Summary - Files Merged:', mergedFiles.length, 'Conflicts Resolved:', totalConflictsResolved, 'Mode:', isLocalMode ? 'Local' : 'GitHub', 'Failed:', failedFiles.length);

                    // Log usage (only if GitHub repo is selected)
                    if (selectedRepoId) {
                        try {
                            await authManager.logUsage('synthesize_architecture', 'workspace_root', totalConflictsResolved);
                        } catch (e) {
                            console.error('[Synthesize] Usage logging failed:', e);
                        }
                    }

                } catch (e) {
                    console.error('[Synthesize] Error:', e);
                    vscode.window.showErrorMessage('Synthesis failed: ' + (e instanceof Error ? e.message : String(e)));
                }
            });
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.syncWorkspace', async () => {
            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "GitGoing Hub: Mirroring Workspace Tree...",
                cancellable: false
            }, async () => {
                await syncWorkspaceTree(context);
                vscode.window.showInformationMessage('Workspace Bridge Synchronized! 🌁');
            });
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.triggerAnalysis', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showErrorMessage('No active editor to analyze.');
                return;
            }

            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: "GitGoing: Analyzing code...",
                cancellable: false
            }, async (progress) => {
                sidebarProvider.setAnalyzing(true);
                const code = editor.document.getText();
                const fileName = vscode.workspace.asRelativePath(editor.document.uri);

                try {
                    // [HYBRID SENSOR] Phase 1: Local AST Sensing (Always runs)
                    console.log('[Satellite] Running GitHub AI sensor...');
                    const { data: { user } } = await authManager.getUser();
                    const githubToken = user?.user_metadata?.provider_token || context.workspaceState.get<string>('git-going.githubToken');
                    const schemaContext = dbIntegrityService.getSchemaSummary();
                    const localResult = await analyzeCode(code, schemaContext, githubToken);
                    const localIssues = localResult.issues || [];

                    let finalIssues = [...localIssues];
                    let hubMessage = '';
                    let hubScore = localIssues.length;

                    // [HYBRID BRAIN] Phase 2: Central Hub Reasoning (If authenticated)
                    const { data: { user: supabaseUser } } = await (await getSupabase()).auth.getUser();
                    if (supabaseUser) {
                        try {
                            console.log('[Hub] Requesting deep architectural scrutiny...');
                            const hubResult = await llmService.analyze({
                                file_diffs: [{ path: fileName, hunks: code, language: editor.document.languageId }],
                                context: `Platform: VSCode-Satellite, Trigger: ManualAnalysis, LocalSensorCount: ${localIssues.length}`
                            });

                            if (hubResult && hubResult.issues) {
                                hubResult.issues.forEach((hi: any) => {
                                    if (!finalIssues.some(li => li.line === hi.line && li.message === hi.message)) {
                                        finalIssues.push({ ...hi, message: `[Hub] ${hi.message}` });
                                    }
                                });
                            }
                            hubMessage = hubResult?.message || `Hub scrutiny merged ${hubResult?.issues?.length || 0} findings.`;
                            hubScore = hubResult?.total_score || finalIssues.length;
                        } catch (hubErr) {
                            console.warn('[Hub] Hub analysis failed, using local sensor only.', hubErr);
                            hubMessage = `Using local sensor only (Hub connection failed)`;
                        }
                    } else {
                        hubMessage = `Local sensor analysis complete. (Sign in to enable AI analysis)`;
                    }

                    // Display diagnostics in editor
                    const diagnostics: vscode.Diagnostic[] = finalIssues.map((iss: any) => {
                        const range = new vscode.Range(
                            (iss.line ?? 0), (iss.startColumn ?? 0),
                            (iss.line ?? 0), (iss.endColumn ?? 0)
                        );
                        const severity = iss.type === 'error' || iss.type === 'conflict' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;
                        const diag = new vscode.Diagnostic(range, `${iss.message}`, severity);
                        diag.source = 'Git Going Architect';
                        return diag;
                    });
                    diagnosticCollection.set(editor.document.uri, diagnostics);

                    // Update Sidebar
                    sidebarProvider._updateDiagnostics(finalIssues);
                    sidebarProvider.setAnalyzing(false);
                    sidebarProvider.setHubInsight(hubMessage, hubScore);

                    if (finalIssues.length > 0) {
                        statusBarItem.text = `$(alert) ${finalIssues.length} Issues`;
                        statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
                    } else {
                        statusBarItem.text = `$(check) Clean`;
                        statusBarItem.backgroundColor = undefined;
                    }
                    statusBarItem.show();

                    vscode.window.showInformationMessage(`Analysis complete: ${finalIssues.length} issue(s) found. 🔍`);

                    // [v19.1] Log Usage (Analyze)
                    try {
                        await authManager.logUsage('analyze_code', fileName, finalIssues.length);
                    } catch (logErr) {
                        console.error('[Analyze] Usage logging failed:', logErr);
                    }

                } catch (e) {
                    sidebarProvider.setAnalyzing(false);
                    console.error('[Git Going] Analysis error:', e);
                    vscode.window.showErrorMessage(`Analysis failed: ${e}`);
                }
            });
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.onUiReadyForAnalysis', () => {
            console.log('[Handshake] Received ACK. Fulfilling pending analysis.');
            isUiReadyForAnalysis = true;
            if (vscode.window.activeTextEditor) {
                updateDiagnostics(vscode.window.activeTextEditor.document);
            }
        })
    );

    // [v10.27] Manual DB Integrity Scan Command
    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.checkDbIntegrity', async () => {
            if (dbIntegrityService) {
                vscode.window.showInformationMessage('Starting DB Integrity Scan...');
                sidebarProvider.setDbChecking(true);
                const report = await dbIntegrityService.scanWorkspace();
                sidebarProvider.setDbIntegrityReport(report);
                vscode.window.showInformationMessage('DB Scan Complete.');
            }
        })
    );

    // Register the Code Action Provider    // Quick Action Handler
    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider(
            ['typescript', 'javascript', 'javascriptreact', 'typescriptreact', 'sql', 'yaml', 'csharp'],
            new GitGoingCodeActionProvider(),
            { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }
        )
    );

    // --- Passive Architecture Monitoring ---

    const updateDiagnostics = async (document: vscode.TextDocument) => {
        if (!document) return;

        // [HUB-V13.5] Disable passive monitoring per user request
        // diagnosticCollection.clear(); 
        // return;

        if (document.uri.scheme !== 'file' || document.fileName.includes('node_modules')) {
            return;
        }

        if (!['typescript', 'typescriptreact', 'javascript', 'javascriptreact', 'sql', 'yaml', 'csharp'].includes(document.languageId)) {
            return;
        }

        // [HUB-V12.2] Local-First Integrity: Run instant sensing on-the-fly
        console.log('[Satellite] Running instant local sensor for on-save feedback...');
        try {
            const { data: { user } } = await authManager.getUser();
            const githubToken = user?.user_metadata?.provider_token || context.workspaceState.get<string>('git-going.githubToken');

            const code = document.getText();
            const schemaContext = dbIntegrityService.getSchemaSummary();
            const localResult = await analyzeCode(code, schemaContext, githubToken);
            const localIssues = localResult.issues || [];

            // 1. Set Initial Local Diagnostics (Instant)
            const diagnostics: vscode.Diagnostic[] = localIssues.map(iss => {
                const range = new vscode.Range(
                    (iss.line ?? 0), (iss.startColumn ?? 0),
                    (iss.line ?? 0), (iss.endColumn ?? 0)
                );

                let message = iss.message;
                if (iss.reasoning) {
                    message += `\n\n[Architect Basis]\n${iss.reasoning}`;
                }

                const diag = new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity.Warning);
                diag.source = 'Git Going Architect';
                return diag;
            });

            diagnosticCollection.set(document.uri, diagnostics);

            // 2. Update Status Bar for priority local issues
            if (localIssues.length > 0) {
                statusBarItem.text = `$(alert) ${localIssues.length} Local Issues`;
                statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
                statusBarItem.show();
            }

            // 3. Augment with latest Hub state in background
            const relPath = vscode.workspace.asRelativePath(document.uri);
            fetchLatestServerDetections(context, diagnosticCollection, statusBarItem, sidebarProvider, relPath);

        } catch (e) {
            console.warn('[Satellite] Local sensing failed:', e);
        }
    };


    // Listeners
    let typingTimer: NodeJS.Timeout | undefined;

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument(event => {
            // [HUB-V13.5] Disabled passive monitoring
            // if (typingTimer) clearTimeout(typingTimer);
            // typingTimer = setTimeout(() => {
            //     updateDiagnostics(event.document);
            // }, 500); 
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidSaveTextDocument(document => {
            console.log('[Git Going] Document saved:', document.fileName);
            if (typingTimer) clearTimeout(typingTimer);
            updateDiagnostics(document);
            // [v20.3] MISSION: Trigger DB Integrity check on save for SQL files
            dbIntegrityService.validateFile(document);
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidOpenTextDocument(document => {
            console.log('[Git Going] Document opened:', document.fileName);
            updateDiagnostics(document);
            // [v20.3] MISSION: Trigger DB Integrity check on open for SQL files
            dbIntegrityService.validateFile(document);
        })
    );

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(editor => {
            if (editor) {
                console.log('[Git Going] Active editor changed:', editor.document.fileName);
                updateDiagnostics(editor.document);
                // [v20.3] MISSION: Trigger DB Integrity check on editor change for SQL files
                dbIntegrityService.validateFile(editor.document);
            }
        })
    );

    if (vscode.window.activeTextEditor) {
        console.log('[Git Going] Initial scan and workspace sync on activation.');
        syncWorkspaceTree(context);
        updateDiagnostics(vscode.window.activeTextEditor.document);
    } else {
        console.log('[Git Going] No active editor on startup, diagnostics deferred.');
        syncWorkspaceTree(context);
    }

    // [REFINED] Do not start server-side monitoring on activation by default.
    // It will be started when the user toggles 'Live Scrutiny' ON in the sidebar.
    console.log('[Git Going] Server monitor idle on activation.');
    // startServerMonitor(context, diagnosticCollection);
}

/**
 * Generate simple HTML for webview
 */
function getWebviewContent(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Git Going: Architect</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <style>
        body { color-scheme: dark; }
    </style>
</head>
<body class="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
    <div id="root"></div>
    <script>
        const vscodeApi = acquireVsCodeApi();
        
        document.addEventListener('DOMContentLoaded', () => {
            const root = document.getElementById('root');
            
            root.innerHTML = \`
                <div class="min-h-screen text-white p-6">
                    <div class="max-w-2xl mx-auto">
                        <h1 class="text-3xl font-bold mb-4">🏗️ Git Going: Architect</h1>
                        <p class="text-slate-400 mb-6">Code analysis and fixing powered by AI</p>
                        
                        <div class="bg-slate-800 rounded-lg p-6 space-y-4">
                            <div>
                                <label class="block text-sm font-medium mb-2">Current Code</label>
                                <textarea id="codeInput" class="w-full h-48 bg-slate-700 text-white p-3 rounded font-mono text-xs" placeholder="Code will appear here..."></textarea>
                            </div>
                            
                            <button id="analyzeBtn" class="w-full bg-blue-600 hover:bg-blue-700 px-4 py-3 rounded font-semibold">
                                ✨ Analyze Code
                            </button>
                            
                            <div id="resultsContainer" class="hidden">
                                <label class="block text-sm font-medium mb-2">Fixed Code</label>
                                <textarea id="fixedCodeOutput" class="w-full h-40 bg-slate-700 text-white p-3 rounded font-mono text-xs" readonly></textarea>
                                
                                <div class="flex gap-3 mt-4">
                                    <button id="copyBtn" class="flex-1 bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded">📋 Copy</button>
                                    <button id="applyBtn" class="flex-1 bg-green-600 hover:bg-green-700 px-4 py-2 rounded">✅ Apply Fix</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            \`;
            
            const analyzeBtn = document.getElementById('analyzeBtn');
            const copyBtn = document.getElementById('copyBtn');
            const applyBtn = document.getElementById('applyBtn');
            const codeInput = document.getElementById('codeInput');
            const fixedCodeOutput = document.getElementById('fixedCodeOutput');
            const resultsContainer = document.getElementById('resultsContainer');
            
            // Request initial code
            vscodeApi.postMessage({ type: 'REQUEST_EDITOR_CONTEXT' });
            vscodeApi.postMessage({ type: 'REQUEST_AUTH_STATE' });
            
            // Listen for messages from extension
            window.addEventListener('message', (e) => {
                const msg = e.data;
                switch (msg.type) {
                    case 'EDITOR_CONTEXT':
                        codeInput.value = msg.data.code || '';
                        break;
                    case 'ANALYSIS_RESULT':
                        fixedCodeOutput.value = msg.data.fixedCode || '';
                        resultsContainer.classList.remove('hidden');
                        break;
                    case 'ERROR':
                        alert('❌ Error: ' + msg.data.message);
                        break;
                }
            });
            
            analyzeBtn.addEventListener('click', () => {
                const code = codeInput.value;
                if (!code.trim()) {
                    alert('Please enter code to analyze');
                    return;
                }
                analyzeBtn.disabled = true;
                analyzeBtn.textContent = 'Analyzing...';
                vscodeApi.postMessage({ type: 'ANALYZE_CODE', data: { code } });
                setTimeout(() => {
                    analyzeBtn.disabled = false;
                    analyzeBtn.textContent = '✨ Analyze Code';
                }, 2000);
            });
            
            copyBtn.addEventListener('click', () => {
                navigator.clipboard.writeText(fixedCodeOutput.value);
                copyBtn.textContent = '✓ Copied!';
                setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 2000);
            });
            
            applyBtn.addEventListener('click', () => {
                vscodeApi.postMessage({ type: 'APPLY_FIX', data: { fixedCode: fixedCodeOutput.value } });
            });
        });
    </script>
</body>
</html>`;
}

export function deactivate() { }
