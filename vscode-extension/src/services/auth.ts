
import * as vscode from 'vscode';
import { getSupabase } from './supabase';



const TOKEN_KEY = 'supabase_access_token';

export class AuthManager {
    constructor(private context: vscode.ExtensionContext) { }

    async loginWithSession(accessToken: string, refreshToken: string): Promise<boolean> {
        if (!accessToken || !refreshToken) {
            vscode.window.showErrorMessage('Invalid session data received.');
            return false;
        }

        console.log(`[Auth] Starting login sequence. AccessToken (${accessToken.length} chars), RefreshToken (${refreshToken.length} chars)`);

        let session = null;
        let lastError: any = null;

        // Strategy 1: Try setSession with both tokens (works if access_token is still valid)
        try {
            console.log('[Auth] Strategy 1: setSession with both tokens...');
            const sb = await getSupabase();
            const result = await sb.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
            });

            console.log(`[Auth] Strategy 1 Result: ${result.data.session ? 'SUCCESS' : 'FAILURE'}. Error: ${result.error?.message || 'None'}`);
            if (result.data.session) {
                session = result.data.session;
            } else {
                lastError = result.error;
            }
        } catch (e: any) {
            lastError = e;
            console.error('[Auth] Strategy 1 exception:', e);
        }

        // Strategy 2: Use refreshSession with refresh_token only (works for expired access_token)
        if (!session) {
            try {
                console.log('[Auth] Strategy 2: refreshSession with refresh_token only...');
                const sb = await getSupabase();
                // First, we need a minimal session set to use refreshSession
                // We can use setSession with a dummy/expired access token to register refresh
                await sb.auth.setSession({
                    access_token: 'EXPIRED_DUMMY_TOKEN',
                    refresh_token: refreshToken,
                } as any);

                // Now call refreshSession - this will use the refresh_token we just set
                const refreshResult = await sb.auth.refreshSession();

                if (refreshResult.data.session) {
                    console.log('[Auth] Strategy 2 SUCCESS!');
                    session = refreshResult.data.session;
                } else {
                    lastError = refreshResult.error;
                    console.warn('[Auth] Strategy 2 failed:', refreshResult.error?.message || 'No session');
                }
            } catch (e: any) {
                lastError = e;
                console.error('[Auth] Strategy 2 exception:', e);
            }
        }

        // Final check
        if (!session) {
            const sb = await getSupabase();
            const check = await sb.auth.getSession();
            if (check.data.session) {
                console.log('[Auth] Session detected via final getSession() check!');
                session = check.data.session;
            }
        }

        if (!session) {
            console.error('[Auth] ALL STRATEGIES FAILED. Last error:', lastError);
            const msg = lastError?.message || 'All authentication strategies exhausted';
            vscode.window.showErrorMessage(`Login failed: ${msg}`);
            return false;
        }

        // Securely store both tokens
        await this.context.secrets.store(TOKEN_KEY, JSON.stringify({
            accessToken: session.access_token,
            refreshToken: session.refresh_token
        }));

        // Double verification: Ensure the user is actually retrievable
        const sb = await getSupabase();
        const { data: { user } } = await sb.auth.getUser();
        if (!user) {
            console.warn('[Auth] Session set but getUser failed. Forcing refresh...');
            const { data: { session: refreshedSession }, error: refreshError } = await sb.auth.refreshSession();
            if (refreshedSession) {
                console.log('[Auth] Successfully refreshed session after empty user check.');
                await this.context.secrets.store(TOKEN_KEY, JSON.stringify({
                    accessToken: refreshedSession.access_token,
                    refreshToken: refreshedSession.refresh_token
                }));
            } else {
                console.error('[Auth] Refresh failed after empty user check. Error:', refreshError?.message);
                vscode.window.showErrorMessage('Session active but user details could not be retrieved.');
                return false;
            }
        }

        console.log(`[Auth] Login successful for user: ${user?.email || 'unknown'}`);
        return true;
    }

    async logout(): Promise<void> {
        try {
            const sb = await getSupabase();
            const { error } = await sb.auth.signOut();
            if (error) {
                console.warn('[Auth] SignOut API error (ignoring to force local cleanup):', error);
            }
        } catch (e) {
            console.error('[Auth] SignOut exception:', e);
        }

        // Force cleanup of local storage/secrets regardless of server response
        await this.context.secrets.delete(TOKEN_KEY);

        // Double-tap: Force clear the client session state manually ensuring no zombies
        // (Attempt to set null session to clear any efficient internal persistence)
        try {
            // @ts-ignore
            const sb = await getSupabase();
            await sb.auth.setSession({ access_token: null, refresh_token: null });
        } catch (e) { /* ignore */ }

        vscode.window.showInformationMessage('Logged out from Git Going.');
    }

    async restoreSession(): Promise<boolean> {
        const stored = await this.context.secrets.get(TOKEN_KEY);
        if (!stored) {
            return false;
        }

        let sessionData;
        try {
            sessionData = JSON.parse(stored);
        } catch (e) {
            await this.context.secrets.delete(TOKEN_KEY);
            return false;
        }

        const { accessToken, refreshToken } = sessionData;
        if (!accessToken || !refreshToken) {
            await this.context.secrets.delete(TOKEN_KEY);
            return false;
        }

        // Try to set the session
        const sb = await getSupabase();
        const { data: sessionResponse, error } = await sb.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
        });

        if (error) {
            console.warn('[Auth] setSession failed during restore:', error.message);
        }

        // Verify user, if it fails, try to refresh
        let { data: { user } } = await sb.auth.getUser();
        if (user) {
            return true;
        }

        console.log('[Auth] User not found with stored session, attempting refresh...');
        const { data: refreshedSessionData, error: refreshError } = await sb.auth.refreshSession();

        if (refreshError || !refreshedSessionData.session) {
            console.error('[Auth] Session restore failed, refresh also failed:', refreshError?.message);
            await this.context.secrets.delete(TOKEN_KEY);
            return false;
        }

        // Store the new, refreshed tokens
        await this.context.secrets.store(TOKEN_KEY, JSON.stringify({
            accessToken: refreshedSessionData.session.access_token,
            refreshToken: refreshedSessionData.session.refresh_token,
        }));

        console.log('[Auth] Session restored and refreshed successfully.');
        return true;
    }

    async getUser() {
        const sb = await getSupabase();
        return sb.auth.getUser();
    }

    async signInWithGitHub(): Promise<void> {
        // [v20.2] MISSION: Session Clean-up (Prevent Auth Loop)
        // Force clear any efficient internal persistence before starting new OAuth flow
        console.log('[Auth] Mission: Executing forceRefresh session cleanup before new login...');
        try {
            await this.logout(); // Reuse our robust logout which cleans local secrets and client state
        } catch (e) {
            console.warn('[Auth] Pre-login cleanup notice:', e);
        }


        const sb = await getSupabase();
        const { data, error } = await sb.auth.signInWithOAuth({
            provider: 'github',
            options: {
                // [v20.5] FIX: Use Web App as reliable bridge. Reference: LoginPage.tsx
                redirectTo: `https://gitgoing.netlify.app/login?redirectToVsCode=true`,
                queryParams: {
                    login: '' // Empty string forces re-authentication / account picker
                }
            }
        });

        if (error) {
            vscode.window.showErrorMessage(`GitHub login failed: ${error.message}`);
            return;
        }
        if (data.url) {
            vscode.env.openExternal(vscode.Uri.parse(data.url));
        }
    }

    /**
     * [v19.0] Uses VS Code's official Authentication API to get a GitHub token.
     */
    async signInWithVSCodeGitHub(): Promise<string | null> {
        try {
            const session = await vscode.authentication.getSession('github', ['repo', 'user:email'], { createIfNone: true });
            if (session) {
                console.log('[Auth] VS Code GitHub Session acquired for:', session.account.label);
                // We store this in workspace state for easy access during the rest of the session
                await this.context.workspaceState.update('git-going.githubToken', session.accessToken);
                return session.accessToken;
            }
            return null;
        } catch (e) {
            console.error('[Auth] VS Code GitHub Authentication failed:', e);
            return null;
        }
    }

    /**
     * [v19.1] Checks if the user has remaining quota for a specific action.
     */

    async checkQuota(actionType: string): Promise<boolean> {
        const sb = await getSupabase();
        const { data, error } = await sb.rpc('check_quota', { p_action_type: actionType });
        if (error) {
            console.error('[Auth] Quota check error:', error.message);
            return true; // Fallback to allow rather than block on DB error
        }
        return !!data;
    }

    /**
     * [v19.1] Logs usage of a feature and returns quota status.
     */

    async logUsage(actionType: string, targetFile: string, issuesFound: number = 0): Promise<any> {
        const sb = await getSupabase();
        const { data, error } = await sb.rpc('log_usage', {
            p_action_type: actionType,
            p_target_file: targetFile,
            p_issues_found: issuesFound
        });
        if (error) {
            console.error('[Auth] Usage logging error:', error.message);
            return null;
        }
        return data;
    }
}
