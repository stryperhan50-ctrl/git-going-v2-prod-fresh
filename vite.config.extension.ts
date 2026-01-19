import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import fs from 'fs';

// Copy manifest plugin
const copyManifest = () => {
    return {
        name: 'copy-manifest',
        writeBundle() {
            const manifestPath = resolve(__dirname, 'chrome-extension/public/manifest.json'); // Corrected path
            const destPath = resolve(__dirname, 'dist-extension/manifest.json');
            fs.copyFileSync(manifestPath, destPath);
            console.log('Manifest copied to dist-extension');
        }
    };
};

export default defineConfig({
    plugins: [react(), copyManifest()],
    root: '.', // Root is project root to access src components
    build: {
        outDir: 'dist-extension',
        emptyOutDir: true,
        rollupOptions: {
            input: {
                sidepanel: resolve(__dirname, 'chrome-extension/index.html'),
                background: resolve(__dirname, 'chrome-extension/src/background.ts'),
                content: resolve(__dirname, 'chrome-extension/src/content.ts'),
            },
            output: {
                entryFileNames: '[name].js',
                chunkFileNames: '[name]-[hash].js',
                assetFileNames: '[name]-[hash].[ext]'
            }
        }
    },
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src')
        }
    }
});
