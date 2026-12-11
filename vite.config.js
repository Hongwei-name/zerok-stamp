import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    proxy: {
      '/stamp': { target: 'http://127.0.0.1:3177', changeOrigin: false },
      '/import': { target: 'http://127.0.0.1:3177', changeOrigin: false },
      '/convert': { target: 'http://127.0.0.1:3177', changeOrigin: false },
      '/pdfjs': { target: 'http://127.0.0.1:3177', changeOrigin: false },
    },
  },
});
