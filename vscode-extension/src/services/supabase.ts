import * as vscode from 'vscode';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://cwtdabtcwmywsdzwnybc.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN3dGRhYnRjd215d3NkendueWJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUyNjI3NzEsImV4cCI6MjA4MDgzODc3MX0.L2LGhZK778GF7z1PgGLkybAz0BM15Ed4exmh0XRmfxo';

const config = vscode.workspace.getConfiguration('gitGoing');
const SUPABASE_URL = config.get<string>('supabaseUrl') || DEFAULT_SUPABASE_URL;
const SUPABASE_ANON_KEY = config.get<string>('supabaseAnonKey') || DEFAULT_SUPABASE_ANON_KEY;

import { VSCodeStorageAdapter } from './../lib/storageAdapter';

// [ANTI-GRAVITY] Lazy Load Supabase to optimize Extension Activation Time (< 50ms)
export let _supabase: ReturnType<typeof createClient> | undefined;
let _context: vscode.ExtensionContext | undefined;

export const initSupabase = (context: vscode.ExtensionContext) => {
    _context = context;
    // Client creation is deferred until getSupabase() is called
};

export const getSupabase = async (): Promise<ReturnType<typeof createClient>> => {
    if (_supabase) return _supabase;

    // Create client on-demand
    _supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
            persistSession: true,
            storage: _context ? new VSCodeStorageAdapter(_context) : undefined,
            autoRefreshToken: true,
            detectSessionInUrl: false,
            flowType: 'pkce'
        }
    });

    return _supabase;
};

export const saveConflictDetection = async (
    repoId: string,
    file_path: string,
    conflict_count: number,
    detected_issues: any[],
    status: string = 'pending',
    fixed_code: string | null = null
) => {
    // Basic structural validation
    if (!repoId || !file_path) return { error: 'Missing required fields' };

    const client = await getSupabase();
    const { data: { user } } = await client.auth.getUser();
    if (!user) return { error: 'Not authenticated' };

    return await client
        .from('conflict_detections')
        .insert({
            repository_id: repoId,
            file_path: file_path,
            conflict_count: conflict_count,
            detected_issues: detected_issues,
            user_id: user.id,
            fixed_code: fixed_code,
            // [HUB-V10] Source tracking for Brain-Satellite orchestration
            branch_from: 'main',
            branch_to: 'vscode-live',
            conflict_type: 'logical',
            severity: conflict_count > 0 ? 'medium' : 'low',
            status: status
        })
        .select();
};
