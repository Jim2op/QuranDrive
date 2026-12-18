import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const shim = (file: string) => path.resolve(__dirname, 'shims', file);

/** Runs the shared app code in a browser. `npm run web` */
export default defineConfig(({ mode }) => ({
  root: __dirname,
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: shim('reactNative.ts') },
      {
        find: /^react-native\/.+/,
        replacement: shim('reactNativeInternals.ts'),
      },
      {
        find: /^react-native-safe-area-context$/,
        replacement: shim('safeArea.tsx'),
      },
      {
        find: /^react-native-track-player$/,
        replacement: shim('trackPlayer.ts'),
      },
      {
        find: /^@react-native-async-storage\/async-storage$/,
        replacement: shim('asyncStorage.ts'),
      },
    ],
    // Picks src/**/*.web.ts over the native version of the same file.
    extensions: [
      '.web.tsx',
      '.web.ts',
      '.web.js',
      '.tsx',
      '.ts',
      '.mjs',
      '.js',
      '.jsx',
      '.json',
    ],
  },
  define: {
    __DEV__: JSON.stringify(mode !== 'production'),
    global: 'globalThis',
    'process.env.NODE_ENV': JSON.stringify(mode),
  },
  server: {
    port: 5173,
    fs: { allow: [path.resolve(__dirname, '..')] },
    // EveryAyah's catalogue has no CORS header. See src/api/everyAyahHost.web.ts.
    proxy: {
      '/everyayah': {
        target: 'https://everyayah.com',
        changeOrigin: true,
        rewrite: (url: string) => url.replace(/^\/everyayah/, ''),
      },
    },
  },
  build: {
    outDir: path.resolve(__dirname, '..', 'dist-web'),
    emptyOutDir: true,
  },
}));
