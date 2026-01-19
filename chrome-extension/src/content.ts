console.log('[GitGoing] Content Script Active');

// [Auth Sync] Listen for login events from the Web App
window.addEventListener('GITGOING_AUTH_SYNC', (event: any) => {
    console.log('[GitGoing] Auth Sync Event Detected!', event.detail);
    if (event.detail && event.detail.access_token) {
        chrome.runtime.sendMessage({
            type: 'AUTH_SYNC',
            session: event.detail
        });
        // Optional: Visual feedback on the web page
        const toast = document.createElement('div');
        toast.style.cssText = 'position: fixed; top: 20px; right: 20px; background: #2563eb; color: white; padding: 12px 20px; border-radius: 8px; z-index: 99999; font-family: sans-serif; box-shadow: 0 4px 6px rgba(0,0,0,0.1); display: flex; align-items: center; gap: 8px; animation: slideIn 0.3s ease-out;';
        toast.innerHTML = '<span>🚀 확장 프로그램과 동기화되었습니다!</span>';
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }
});

let lastCode = '';
let lastPath = '';

const scanReplitEditor = () => {
    try {
        // 1. Detect Path (Replit breadcrumbs or title)
        const pathEl = document.querySelector('[data-testid="file-name-breadcrumb"]');
        const currentPath = pathEl?.textContent || 'unknown-file.tsx';

        // 2. Detect Code (CodeMirror 6 structure)
        const editorEl = document.querySelector('.cm-content');
        if (!editorEl) return;

        const currentCode = editorEl.textContent || '';

        // 3. Only send if changed and substantial
        if (currentCode !== lastCode || currentPath !== lastPath) {
            if (currentCode.length > 10) {
                console.log('[GitGoing] Code change detected on Replit:', currentPath);
                chrome.runtime.sendMessage({
                    type: 'CODE_DETECTED',
                    code: currentCode,
                    path: currentPath,
                    source: 'replit'
                });
                lastCode = currentCode;
                lastPath = currentPath;
            }
        }
    } catch (e) {
        console.error('[GitGoing] Editor scan error:', e);
    }
};

// Polling for MVP (Replit DOM is dynamic)
setInterval(scanReplitEditor, 3000);

// Also listen for clicks to trigger immediate scan
document.addEventListener('click', () => {
    setTimeout(scanReplitEditor, 500);
});
