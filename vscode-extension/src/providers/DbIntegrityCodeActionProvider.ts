import * as vscode from 'vscode';
import { DbIntegrityService } from '../services/dbIntegrity';

export class DbIntegrityCodeActionProvider implements vscode.CodeActionProvider {
    constructor(private _dbIntegrityService: DbIntegrityService) { }

    provideCodeActions(document: vscode.TextDocument, range: vscode.Range | vscode.Selection, context: vscode.CodeActionContext, token: vscode.CancellationToken): vscode.ProviderResult<(vscode.Command | vscode.CodeAction)[]> {
        const actions: vscode.CodeAction[] = [];

        for (const diagnostic of context.diagnostics) {
            if (diagnostic.source === 'DB Integrity' && diagnostic.message.startsWith('Duplicate table definition')) {
                const action = new vscode.CodeAction('⚡ Show Conflict (Compare with Duplicate)', vscode.CodeActionKind.QuickFix);
                action.command = {
                    command: 'git-going.resolveDuplicate',
                    title: 'Resolve Duplicate',
                    arguments: [document, diagnostic.range, diagnostic.message]
                };
                actions.push(action);
            }
        }

        return actions;
    }
}
