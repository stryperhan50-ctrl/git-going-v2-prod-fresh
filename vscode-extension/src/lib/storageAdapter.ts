
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

/**
 * [v20.4] Custom Storage Adapter for Supabase Auth in VS Code Extension
 * 
 * Supabase Auth (GoTrue) requires a storage mechanism to persist the session 
 * and PKCE code_verifier. This adapter uses a local JSON file in the 
 * globalStorageUri directory to ensure persistence across VS Code restarts.
 */
export class VSCodeStorageAdapter {
    private storagePath: string;
    private cache: { [key: string]: string } = {};

    constructor(private context: vscode.ExtensionContext) {
        // Ensure storage directory exists
        const storageDir = context.globalStorageUri.fsPath;
        if (!fs.existsSync(storageDir)) {
            fs.mkdirSync(storageDir, { recursive: true });
        }

        this.storagePath = path.join(storageDir, 'supabase-auth-store.json');

        // Load initial state
        this._load();
    }

    private _load() {
        try {
            if (fs.existsSync(this.storagePath)) {
                const data = fs.readFileSync(this.storagePath, 'utf8');
                this.cache = JSON.parse(data);
            }
        } catch (e) {
            console.error('[StorageAdapter] Failed to load storage:', e);
            this.cache = {};
        }
    }

    private _save() {
        try {
            fs.writeFileSync(this.storagePath, JSON.stringify(this.cache, null, 2), 'utf8');
        } catch (e) {
            console.error('[StorageAdapter] Failed to save storage:', e);
        }
    }

    getItem(key: string): string | null {
        return this.cache[key] || null;
    }

    setItem(key: string, value: string): void {
        this.cache[key] = value;
        this._save();
    }

    removeItem(key: string): void {
        delete this.cache[key];
        this._save();
    }
}
