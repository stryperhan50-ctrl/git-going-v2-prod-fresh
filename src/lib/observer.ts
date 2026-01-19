/**
 * [APOLLON L3: Observer Log System]
 * Specialized diagnostic tool for isolating "Heisenberg" bugs in production.
 */
export const Observer = {
    env: import.meta.env.MODE,
    isDev: import.meta.env.DEV,
    isProd: import.meta.env.PROD,

    /**
     * Tracks state changes with precise timestamps and environmental context.
     */
    traceState: (component: string, action: string, data: any) => {
        const timestamp = new Date().toISOString();
        console.log(`%c[Observer][${timestamp}][${component}]`, "color: #3b82f6; font-weight: bold;", action, {
            data,
            env: Observer.env,
            origin: window.location.origin,
            pathname: window.location.pathname,
            hash: !!window.location.hash
        });
    },

    /**
     * Detects Hydration Mismatch by comparing initial server-injected state (if any)
     * with client-side initialization.
     */
    detectHydration: (id: string, clientValue: any) => {
        if (typeof window === 'undefined') return;

        // In Vite SPAs, we check window flags
        const serverFlag = (window as any).__HYDRATION_DATA__?.[id];
        if (serverFlag !== undefined && serverFlag !== clientValue) {
            console.warn(`%c[Observer][Hydration Mismatch]`, "color: #ef4444; font-weight: bold;", {
                id,
                server: serverFlag,
                client: clientValue
            });
        }
    },

    /**
     * Logs Supabase Client Integrity
     */
    auditSupabase: (client: any) => {
        if (!client) {
            console.error("%c[Observer][Critical] Supabase Client is NULL", "color: #ff0000; font-weight: bold;");
            return;
        }
        console.log("%c[Observer][Audit] Supabase Config:", "color: #10b981;", {
            url: client.supabaseUrl,
            keyPrefix: client.supabaseKey?.slice(0, 5) + "...",
            storageType: client.auth?.storage?.constructor?.name || "Unknown"
        });
    }
};
