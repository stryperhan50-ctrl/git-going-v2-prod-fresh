import * as vscode from 'vscode';

export class GitGoingCodeActionProvider implements vscode.CodeActionProvider {

    public static readonly providedCodeActionKinds = [
        vscode.CodeActionKind.QuickFix
    ];

    provideCodeActions(document: vscode.TextDocument, range: vscode.Range | vscode.Selection, context: vscode.CodeActionContext, token: vscode.CancellationToken): vscode.ProviderResult<(vscode.Command | vscode.CodeAction)[]> {
        const actions: vscode.CodeAction[] = [];

        // Filter for diagnostics created by our extension
        const gitGoingDiagnostics = context.diagnostics.filter(
            diag => diag.source === 'Git Going Architect'
        );

        for (const diag of gitGoingDiagnostics) {
            const fix = this.createFix(document, diag);
            if (fix) {
                actions.push(fix);
            }
        }

        return actions;
    }

    private createFix(document: vscode.TextDocument, diagnostic: vscode.Diagnostic): vscode.CodeAction | undefined {
        // The 'code' property of the diagnostic holds the issue type (e.g., 'style', 'conflict')
        const issueType = diagnostic.code as string;

        let fix: vscode.CodeAction | undefined;

        if (diagnostic.message.includes('Use of "var"')) {
            fix = this.createVarFix(document, diagnostic);
        } else if (diagnostic.message.includes('Console.log detected')) {
            fix = this.createConsoleLogFix(document, diagnostic);
        } else if (diagnostic.message.includes('Deep relative import')) {
            fix = this.createRelativeImportFix(document, diagnostic);
        }
        
        return fix;
    }

    private createVarFix(document: vscode.TextDocument, diagnostic: vscode.Diagnostic): vscode.CodeAction {
        const fix = new vscode.CodeAction('Change "var" to "let"', vscode.CodeActionKind.QuickFix);
        fix.edit = new vscode.WorkspaceEdit();
        
        // The diagnostic range should cover the 'var' keyword.
        // We simply replace it with 'let'.
        fix.edit.replace(document.uri, diagnostic.range, 'let');
        fix.diagnostics = [diagnostic];
        fix.isPreferred = true;
        return fix;
    }

    private createConsoleLogFix(document: vscode.TextDocument, diagnostic: vscode.Diagnostic): vscode.CodeAction {
        const fix = new vscode.CodeAction('Comment out console.log', vscode.CodeActionKind.QuickFix);
        fix.edit = new vscode.WorkspaceEdit();

        const line = document.lineAt(diagnostic.range.start.line);
        const originalText = line.text;
        const newText = originalText.replace(/console\.log/g, '// console.log');

        fix.edit.replace(document.uri, line.range, newText);
        fix.diagnostics = [diagnostic];
        return fix;
    }

    private createRelativeImportFix(document: vscode.TextDocument, diagnostic: vscode.Diagnostic): vscode.CodeAction {
        const fix = new vscode.CodeAction('Fix relative import path to use "@/"', vscode.CodeActionKind.QuickFix);
        fix.edit = new vscode.WorkspaceEdit();
        
        const line = document.lineAt(diagnostic.range.start.line);
        const originalText = line.text;
        // This logic is based on runRegexAnalysis from architectEngine.ts
        const newText = originalText.replace(/(\.\.\/)+/g, '@/');

        fix.edit.replace(document.uri, line.range, newText);
        fix.diagnostics = [diagnostic];
        return fix;
    }
}
