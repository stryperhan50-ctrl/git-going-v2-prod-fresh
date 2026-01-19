
import * as fs from 'fs';
import * as readline from 'readline';

/**
 * Core logic for Unity Relinker, decoupled from VS Code.
 */
export class UnityRelinkerCore {

    /**
     * Processes a single file using Streams to ensure low memory footprint.
     * Returns true if file was modified.
     */
    public static async processFile(filePath: string, oldGuid: string, newGuid: string): Promise<boolean> {
        return new Promise((resolve, reject) => {
            const tempPath = `${filePath}.tmp`;
            const readStream = fs.createReadStream(filePath, { encoding: 'utf8' });
            const writeStream = fs.createWriteStream(tempPath, { encoding: 'utf8' });
            const rl = readline.createInterface({ input: readStream, crlfDelay: Infinity });

            let modified = false;
            // Robust Regex: keys like guid: <value> or {fileID: <value>}
            const guidRegex = new RegExp(oldGuid, 'g');

            rl.on('line', (line) => {
                if (line.includes(oldGuid)) {
                    const newLine = line.replace(guidRegex, newGuid);
                    writeStream.write(newLine + '\n');
                    modified = true;
                } else {
                    writeStream.write(line + '\n');
                }
            });

            rl.on('close', () => {
                writeStream.end();
            });

            writeStream.on('finish', () => {
                if (modified) {
                    fs.renameSync(tempPath, filePath); // Atomic replacement
                    resolve(true);
                } else {
                    fs.unlinkSync(tempPath); // Discard temp
                    resolve(false);
                }
            });

            writeStream.on('error', (err) => {
                reject(err);
            });
        });
    }
}
