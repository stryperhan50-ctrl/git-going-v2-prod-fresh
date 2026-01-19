import * as vscode from 'vscode';

export class AntiGravityService {
    private static ANTIGRAVITY_HINT = 'antigravity';

    /**
     * Detects if the current workspace is an Anti-Gravity related project.
     * Checks for:
     * 1. Workspace name containing 'antigravity'
     * 2. Presence of a specific file (e.g., .antigravity or antigravity.config.json)
     */
    public static async isAntiGravityProject(): Promise<boolean> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) return false;

        // 1. Check workspace names
        const hasHintInName = workspaceFolders.some(folder =>
            folder.name.toLowerCase().includes(this.ANTIGRAVITY_HINT)
        );
        if (hasHintInName) return true;

        // 2. Check for signature files
        const hintFiles = await vscode.workspace.findFiles('**/.antigravity', null, 1);
        if (hintFiles.length > 0) return true;

        const configFiles = await vscode.workspace.findFiles('**/antigravity.config.json', null, 1);
        if (configFiles.length > 0) return true;

        return false;
    }

    /**
     * Detects if the current project is a Unity project.
     */
    public static async isUnityProject(): Promise<boolean> {
        const unityFiles = await vscode.workspace.findFiles('**/ProjectSettings/ProjectVersion.txt', null, 1);
        if (unityFiles.length > 0) return true;

        const assetFolders = await vscode.workspace.findFiles('**/Assets/**/*.meta', null, 1);
        if (assetFolders.length > 0) return true;

        return false;
    }

    /**
     * Returns specialized instructions for the Anti-Gravity project.
     */
    public static getSpecializedPrompt(): string {
        return `
[ANTI-GRAVITY SPECIALIZATION]
You are now operating in 'Anti-Gravity Special Mode'. 
The following project-specific rules apply:
1. **Agent Synergy**: Prioritize code structures that allow the 'Antigravity' agent to easily parse and modify.
2. **Architecture Focus**: Ensure all components follow the 'Vow of Silence' efficiency principles.
4. **Unity Geometric Logic**: If analyzing Unity YAML (.prefab, .unity), focus on GUID conflicts and broken component references.
        `.trim();
    }
}
