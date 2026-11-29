import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // host: true exposes the dev server on the LAN so phones can connect by IP.
    host: true,
    port: 5173,
    // In dev, forward the game WebSocket to the Node server (npm run server).
    proxy: {
      '/ws': { target: 'ws://localhost:8080', ws: true },
      '/api': { target: 'http://localhost:8080' },
    },
  },
});
