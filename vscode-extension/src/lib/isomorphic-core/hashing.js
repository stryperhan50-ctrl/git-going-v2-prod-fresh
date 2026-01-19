"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSHA256Hash = createSHA256Hash;
/**
 * Creates a SHA-256 hash of a string.
 * This function is isomorphic and works in both Node.js and browser environments.
 *
 * @param content The string to hash.
 * @returns A promise that resolves with the hex-encoded SHA-256 hash.
 */
async function createSHA256Hash(content) {
    const textAsBuffer = new TextEncoder().encode(content);
    // Browser environment
    if (typeof self !== 'undefined' && self.crypto && self.crypto.subtle) {
        const hashBuffer = await self.crypto.subtle.digest('SHA-256', textAsBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Node.js environment
    if (typeof process !== 'undefined' && process.versions && process.versions.node) {
        const crypto = await (new Function("return import('crypto')")());
        return crypto.createHash('sha256').update(content).digest('hex');
    }
    throw new Error('Unsupported environment: Crypto API not available.');
}
//# sourceMappingURL=hashing.js.map