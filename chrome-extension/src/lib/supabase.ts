
import { createClient } from '@supabase/supabase-js';

// Hardcoded Production Defaults for Chrome Extension
// These are used if environment variables are missing (common in extension context)
const DEFAULT_SUPABASE_URL = 'https://cwtdabtcwmywsdzwnybc.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN3dGRhYnRjd215d3NkendueWJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUyNjI3NzEsImV4cCI6MjA4MDgzODc3MX0.L2LGhZK778GF7z1PgGLkybAz0BM15Ed4exmh0XRmfxo';

// Attempt to use environment variables, fall back to defaults
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
        persistSession: true, // LocalStorage in Sandbox
        autoRefreshToken: true,
        detectSessionInUrl: true // Useful for OAuth redirects
    }
});

// Helper for other components
export const isSupabaseConfigured = (): boolean => true; // Always true due to defaults
