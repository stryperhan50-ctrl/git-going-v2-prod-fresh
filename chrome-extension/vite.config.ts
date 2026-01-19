import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    root: '.',
    base: './', // Important for Chrome Extensions to load assets relatively
    resolve: {
        alias: {
            '@': resolve(__dirname, '../src'), // Allow importing from main src
            // FORCE redirect shared supabase client to our robust extension version
            [resolve(__dirname, '../src/lib/supabase')]: resolve(__dirname, 'src/lib/supabase'),
        },
    },
    envDir: '../', // Load .env from root
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
            input: {
                sidepanel: 'index.html',
                content: 'src/content.ts',
                background: 'src/background.ts',
            },
            output: {
                entryFileNames: (chunkInfo) => {
                    if (chunkInfo.name === 'content' || chunkInfo.name === 'background') return '[name].js';
                    return 'assets/[name]-[hash].js';
                },
                chunkFileNames: `assets/[name]-[hash].js`,
                assetFileNames: `assets/[name]-[hash].[ext]`
            }
        },
    },
})
