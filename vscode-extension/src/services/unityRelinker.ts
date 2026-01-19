import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { UnityRelinkerCore } from './unityRelinkerCore';

/**
 * [ANTI-GRAVITY] Unity Global Asset Relinker
 * 
 * Efficiently replaces GUIDs across massive Unity projects without loading entire files into memory.
 * Uses Node.js Read/Write streams for O(1) memory usage per file.
 */
export class UnityRelinker {

    /**
     * Replaces all occurrences of oldGuid with newGuid in all Unity YAML files.
     */
    public static async relinkGuid(oldGuid: string, newGuid: string): Promise<{ modified: number, scanned: number }> {
        if (!oldGuid || !newGuid || oldGuid === newGuid) return { modified: 0, scanned: 0 };

        const unityFiles = await vscode.workspace.findFiles('**/*.{prefab,unity,asset,meta}', '**/node_modules/**');
        let modifiedCount = 0;

        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Relinking Unity GUIDs...`,
            cancellable: true
        }, async (progress, token) => {
            const total = unityFiles.length;
            let current = 0;

            for (const file of unityFiles) {
                if (token.isCancellationRequested) break;

                current++;
                progress.report({ message: `${current}/${total}: ${path.basename(file.fsPath)}`, increment: (1 / total) * 100 });

                const wasModified = await UnityRelinkerCore.processFile(file.fsPath, oldGuid, newGuid);
                if (wasModified) modifiedCount++;
            }
        });

        return { modified: modifiedCount, scanned: unityFiles.length };
    }

    // processFile moved to UnityRelinkerCore
}
