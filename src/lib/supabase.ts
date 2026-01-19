import { createClient, SupabaseClient } from '@supabase/supabase-js'

/**
 * [APOLLON L0 Protocol: Data Integrity]
 * Ensures environment variables are sanitized without mangling valid credentials.
 * 
 * Logic Chain:
 * 1. Null Check -> 2. Text Normalization -> 3. Boundary Verification
 */
const sanitizeConfigValue = (val: string | undefined): string => {
    if (!val) return '';
    return val
        // Remove whitespace and invisible markers
        .trim()
        // Boundary Verification: Remove accidental trailing characters common in copy-paste
        .replace(/[.;,]+$/, '')
        // Ensure no trailing slash for URL consistency
        .replace(/\/+$/, '');
};

/**
 * [APOLLON Immutable Knowledge Graph]
 * Pre-compiled configuration state to prevent creative variable resolution.
 */
interface AuthConfig {
    readonly url: string;
    readonly anonKey: string;
    readonly isValid: boolean;
}

const CONFIG: AuthConfig = (() => {
    const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
    const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

    // APOLLON L0: Masking sensitive logs but providing structural feedback
    const url = sanitizeConfigValue(rawUrl);
    const anonKey = sanitizeConfigValue(rawKey);

    return {
        url,
        anonKey,
        isValid: !!url && !!anonKey &&
            url.startsWith('https://') &&
            anonKey.length > 20 &&
            url !== 'your_supabase_url'
    };
})();

/**
 * [APOLLON Logic Gate: Client Orchestrator]
 * Self-contained singleton initialization with analytical error reporting.
 */
export const supabase: SupabaseClient | null = (() => {
    if (!CONFIG.isValid) {
        console.warn('⚠️ [APOLLON L0] Supabase configuration is invalid. Entering offline mode.');
        return null;
    }

    try {
        return createClient(CONFIG.url, CONFIG.anonKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        });
    } catch (error: any) {
        console.error("❌ [APOLLON L0] Supabase initialization failed:", {
            type: error.name,
            message: error.message,
            solution: "Please check VITE_SUPABASE_URL and ANON_KEY for security settings."
        });
        return null;
    }
})();

export const isSupabaseConfigured = (): boolean => CONFIG.isValid;

