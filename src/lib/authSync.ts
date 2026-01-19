export const broadcastAuthToExtension = (session: any) => {
    if (!session) return;

    // Dispatch event for Content Script to catch
    const event = new CustomEvent('GITGOING_AUTH_SYNC', {
        detail: {
            access_token: session.access_token,
            refresh_token: session.refresh_token,
            user: session.user
        }
    });
    window.dispatchEvent(event);
    console.log('[Auth] Broadcasted session to extension listeners');
};
