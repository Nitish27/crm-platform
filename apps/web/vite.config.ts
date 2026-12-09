import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: { include: ['react-hook-form', '@hookform/resolvers/zod'] },
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:4100', changeOrigin: true } },
  },
  preview: {
    proxy: { '/api': { target: 'http://127.0.0.1:4100', changeOrigin: true } },
  },
  build: {
    rolldownOptions: {
      output: {
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /\/node_modules\/(react|react-dom|scheduler)\//,
              priority: 30,
            },
            {
              name: 'radix-vendor',
              test: /\/node_modules\/(@radix-ui|radix-ui)\//,
              priority: 20,
            },
            {
              name: 'tanstack-vendor',
              test: /\/node_modules\/@tanstack\//,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
});
