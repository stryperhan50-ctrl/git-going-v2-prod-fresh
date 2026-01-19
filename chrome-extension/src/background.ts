// Background Service Worker for Git Going Chrome Extension
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('[GitGoing] Background received message:', message.type);

    if (message.type === 'CODE_DETECTED') {
        // Relay to side panel (if open)
        // Note: Side panel doesn't have a tabId, so we broadcast or use storage
        chrome.storage.local.set({
            detectedCode: message.code,
            detectedPath: message.path,
            detectedTimestamp: Date.now()
        });

        // Also try to send directly if sidepanel is listening
        chrome.runtime.sendMessage(message);
    }

    if (message.type === 'AUTH_SYNC') {
        console.log('[GitGoing] Background handling AUTH_SYNC');
        // Save to storage so Side Panel can pick it up
        chrome.storage.local.set({
            authSession: message.session,
            authTimestamp: Date.now()
        });

        // Broadcast to Side Panel
        chrome.runtime.sendMessage({
            type: 'AUTH_SYNC_PROPAGATE',
            session: message.session
        });
    }
    return true;
});
