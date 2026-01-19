"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateQuantum = generateQuantum;
exports.verifyQuantum = verifyQuantum;
const hashing_1 = require("./hashing");
/**
 * Normalizes content and generates a data quantum with a SHA-256 hash.
 * - Normalizes line endings (CRLF to LF).
 * - Trims trailing whitespace from each line.
 * - Ensures a single newline at the end of the file.
 *
 * @param content The raw string content.
 * @returns A DataQuantum object containing the normalized content and its hash.
 */
async function generateQuantum(content) {
    // 1. Normalize line endings (CRLF -> LF) and replace tabs with spaces.
    let normalizedContent = content.replace(/\r\n/g, '\n');
    // 2. Trim trailing whitespace from each line
    normalizedContent = normalizedContent
        .split('\n')
        .map(line => line.trimEnd())
        .join('\n');
    // 3. Ensure a single trailing newline
    normalizedContent = normalizedContent.trimEnd() + '\n';
    const hash = await (0, hashing_1.createSHA256Hash)(normalizedContent);
    return {
        normalizedContent,
        hash,
    };
}
/**
 * Verifies if a given content produces the expected hash.
 * @param content The content to verify.
 * @param expectedHash The expected hash.
 * @returns A promise that resolves if the hash matches, otherwise throws a 'Sync Conflict' error.
 */
async function verifyQuantum(content, expectedHash) {
    const { hash: newHash } = await generateQuantum(content);
    if (newHash !== expectedHash) {
        throw new Error(`Sync Conflict: Hash mismatch. Expected ${expectedHash}, but got ${newHash}.`);
    }
}
//# sourceMappingURL=index.js.map