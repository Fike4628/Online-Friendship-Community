import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      // API_PROXY_TARGET lets the end-to-end tests point the dev server at their own API instance.
      '/api': process.env.API_PROXY_TARGET || 'http://localhost:4000',
    },
  },
});
