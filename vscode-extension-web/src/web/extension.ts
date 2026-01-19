import * as vscode from 'vscode';
import { SidebarProvider } from '../SidebarProvider';

export function activate(context: vscode.ExtensionContext) {
    console.log('[Git Going Web] Extension activated! 🚀');

    // Create Sidebar Provider
    const sidebarProvider = new SidebarProvider(context.extensionUri, context);

    // Register Webview Provider
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            'git-going-sidebar-view',
            sidebarProvider
        )
    );

    // Register Commands
    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.analyzeCode', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('Open a file to analyze.');
                return;
            }

            const code = editor.document.getText();
            const fileName = vscode.workspace.asRelativePath(editor.document.uri);

            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: 'Analyzing code...',
                cancellable: false
            }, async () => {
                try {
                    const { analyzeCode } = await import('../lib/architectEngine');
                    const result = await analyzeCode(code);

                    if (result.issues && result.issues.length > 0) {
                        sidebarProvider.updateDiagnostics(result.issues);
                        vscode.window.showInformationMessage(`Found ${result.issues.length} issues in ${fileName}`);
                    } else {
                        sidebarProvider.updateDiagnostics([]);
                        vscode.window.showInformationMessage(`No issues found in ${fileName}! ✨`);
                    }
                } catch (err) {
                    console.error('[Git Going Web] Analysis error:', err);
                    vscode.window.showErrorMessage('Failed to analyze code.');
                }
            });
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('git-going.fixAllIssues', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                vscode.window.showWarningMessage('Open a file first.');
                return;
            }

            vscode.window.withProgress({
                location: vscode.ProgressLocation.Notification,
                title: 'Fixing issues...',
                cancellable: false
            }, async () => {
                try {
                    const { analyzeCode } = await import('../lib/architectEngine');
                    const result = await analyzeCode(editor.document.getText());

                    if (result.fixedCode) {
                        const fullRange = new vscode.Range(
                            editor.document.positionAt(0),
                            editor.document.positionAt(editor.document.getText().length)
                        );
                        const edit = new vscode.WorkspaceEdit();
                        edit.replace(editor.document.uri, fullRange, result.fixedCode);
                        await vscode.workspace.applyEdit(edit);

                        sidebarProvider.updateDiagnostics([]);
                        vscode.window.showInformationMessage('All issues fixed! ✅');
                    } else {
                        vscode.window.showInformationMessage('No fixes needed.');
                    }
                } catch (err) {
                    console.error('[Git Going Web] Fix error:', err);
                    vscode.window.showErrorMessage('Failed to fix issues.');
                }
            });
        })
    );

    // Initial welcome message
    vscode.window.showInformationMessage('Git Going (Web) is ready! 🎉');
}

export function deactivate() {
    console.log('[Git Going Web] Extension deactivated.');
}
