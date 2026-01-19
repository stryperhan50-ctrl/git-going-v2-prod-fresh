import { createSHA256Hash } from './hashing';

export interface DataQuantum {
  normalizedContent: string;
  hash: string;
}

/**
 * Normalizes content and generates a data quantum with a SHA-256 hash.
 * - Normalizes line endings (CRLF to LF).
 * - Trims trailing whitespace from each line.
 * - Ensures a single newline at the end of the file.
 *
 * @param content The raw string content.
 * @returns A DataQuantum object containing the normalized content and its hash.
 */
export async function generateQuantum(content: string): Promise<DataQuantum> {
  // 0. Unicode Normalization (NFC)
  let normalizedContent = content.normalize('NFC');

  // 1. Normalize line endings (CRLF -> LF) and replace tabs with spaces.
  normalizedContent = normalizedContent.replace(/\r\n/g, '\n');

  // 2. Trim trailing whitespace from each line
  normalizedContent = normalizedContent
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n');

  // 3. Ensure a single trailing newline
  normalizedContent = normalizedContent.trimEnd() + '\n';

  const hash = await createSHA256Hash(normalizedContent);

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
export async function verifyQuantum(content: string, expectedHash: string): Promise<void> {
  const { hash: newHash } = await generateQuantum(content);
  if (newHash !== expectedHash) {
    throw new Error(`Sync Conflict: Hash mismatch. Expected ${expectedHash}, but got ${newHash}.`);
  }
}
