/* global chrome */
import { MemoryRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '../../src/lib/supabase';
import RepositoriesPage from '../../src/pages/RepositoriesPage';
import ArchitectMode from '../../src/ArchitectMode';
import LoginPage from '../../src/pages/LoginPage';
import { Loader2 } from 'lucide-react';

// Wrapper to handle session check
const SessionGuard = ({ children }: { children: React.ReactNode }) => {
    const [loading, setLoading] = useState(true);
    const [session, setSession] = useState<any>(null);
    const [detectedCode, setDetectedCode] = useState<{ code: string, path: string } | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        supabase?.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
            setLoading(false);
        });

        const {
            data: { subscription },
        } = supabase?.auth.onAuthStateChange((_event, session) => {
            setSession(session);
        }) || { data: { subscription: null } };

        // [Chrome Extension] Listen for detection from content scripts AND Auth Sync
        const messageListener = (message: any) => {
            if (message.type === 'CODE_DETECTED') {
                console.log('[GitGoing] App received code from background/content');
                setDetectedCode({ code: message.code, path: message.path });
            }
            if (message.type === 'AUTH_SYNC_PROPAGATE') {
                console.log('[GitGoing] Auto-login triggered via Sync');
                if (message.session?.access_token && message.session?.refresh_token) {
                    supabase?.auth.setSession({
                        access_token: message.session.access_token,
                        refresh_token: message.session.refresh_token
                    });
                }
            }
        };
        chrome.runtime.onMessage.addListener(messageListener);

        // Check local storage for initial auth sync (in case we missed the message)
        chrome.storage.local.get(['authSession'], (result) => {
            if (result.authSession && result.authSession.access_token) {
                console.log('[GitGoing] Found persisted session in storage');
                supabase?.auth.setSession({
                    access_token: result.authSession.access_token,
                    refresh_token: result.authSession.refresh_token
                });
            }
        });

        return () => {
            subscription?.unsubscribe();
            chrome.runtime.onMessage.removeListener(messageListener);
        };
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-slate-950 text-white">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            </div>
        );
    }

    if (!session) {
        return <Navigate to="/login" replace />;
    }

    return (
        <>
            {detectedCode && (
                <div className="fixed top-4 left-4 right-4 bg-blue-600/90 backdrop-blur-md border border-blue-400 p-3 rounded-xl z-[100] shadow-2xl animate-fade-in-down">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-blue-100 flex items-center gap-2">
                            <span className="animate-pulse w-2 h-2 bg-blue-300 rounded-full" />
                            EXTERNAL CODE DETECTED
                        </span>
                        <button onClick={() => setDetectedCode(null)} className="text-blue-200 hover:text-white text-xs">✕</button>
                    </div>
                    <p className="text-sm font-mono text-white mb-3 truncate opacity-80">{detectedCode.path}</p>
                    <button
                        onClick={() => {
                            navigate('/architect', { state: { initialCode: detectedCode.code, repoName: 'external-scan' } });
                            setDetectedCode(null);
                        }}
                        className="w-full py-2 bg-white text-blue-600 rounded-lg text-xs font-black shadow-lg hover:bg-blue-50 transition-active active:scale-95 flex items-center justify-center gap-2"
                    >
                        아키텍처 분석하기 →
                    </button>
                </div>
            )}
            {children}
        </>
    );
};

function App() {
    return (
        <MemoryRouter>
            <div className="min-h-screen bg-slate-950 text-white">
                <Routes>
                    <Route path="/login" element={<div className="p-4"><LoginPage /></div>} />
                    <Route
                        path="/"
                        element={
                            <SessionGuard>
                                <Navigate to="/repositories" replace />
                            </SessionGuard>
                        }
                    />
                    <Route
                        path="/repositories"
                        element={
                            <SessionGuard>
                                <div className="chrome-extension-container">
                                    <RepositoriesPage />
                                </div>
                            </SessionGuard>
                        }
                    />
                    <Route
                        path="/architect"
                        element={
                            <SessionGuard>
                                <div className="chrome-extension-container">
                                    <ArchitectMode />
                                </div>
                            </SessionGuard>
                        }
                    />
                    {/* Fallback */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </div>
        </MemoryRouter>
    );
}

export default App;
