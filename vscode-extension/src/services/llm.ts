import * as vscode from 'vscode';
import { getSupabase } from './supabase';

export class LLMService {
    constructor(private context: vscode.ExtensionContext) { }

    async analyze(payload: any): Promise<any> {
        console.log('[LLMService] Invoking Supabase function "analyze-code"...');

        // The edge function expects a simple { code, context } body.
        // We need to adapt the payload from the extension.
        const codeToAnalyze = payload?.file_diffs?.[0]?.hunks || '';
        const context = payload?.context || '';

        if (!codeToAnalyze) {
            throw new Error('No code found in payload to analyze.');
        }

        const sb = await getSupabase();
        const { data, error } = await sb.functions.invoke('analyze-code', {
            body: {
                code: codeToAnalyze,
                context: context,
                feature_type: 'ConflictResolution_VSCode' // Add a specific feature type for tracking
            },
        });

        if (error) {
            console.error('[LLMService] Supabase function error:', error);
            throw new Error(`Supabase function invocation failed: ${error.message}`);
        }

        console.log('[LLMService] Supabase function success.');
        return data;
    }

    // The following methods are now unused but kept for compatibility
    // in case other parts of the extension still call them.
    // A future refactor could remove them.

    async getPrompt(): Promise<string | null> {
        console.warn('[LLMService] getPrompt is deprecated.');
        return null;
    }

    async savePromptToWorkspace(prompt: string) {
        console.warn('[LLMService] savePromptToWorkspace is deprecated.');
    }

    async setApiKey(key: string) {
        console.warn('[LLMService] setApiKey is deprecated.');
    }

    async setApiUrl(url: string) {
        console.warn('[LLMService] setApiUrl is deprecated.');
    }
}

