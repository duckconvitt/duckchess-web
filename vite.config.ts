import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import {
  handleTtsHttpRequest,
  shutdownTtsWorker,
  warmTtsWorker,
} from './backend/ttsEngine.mjs';
import { handleChessImportHttpRequest } from './backend/chessImport.mjs';
import { handleDbApiHttpRequest } from './backend/dbHttpHandler.mjs';

function chessTutorTtsPlugin() {
  return {
    name: 'chesstutor-neural-tts',
    configureServer(server) {
      if (process.env.VITEST || server.config.mode === 'test') return;
      warmTtsWorker();
      server.httpServer?.once('close', () => {
        shutdownTtsWorker();
      });
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith('/api/db/')) {
          void handleDbApiHttpRequest(req, res);
          return;
        }
        if (req.method === 'GET' && req.url && req.url.startsWith('/api/tts')) {
          void handleTtsHttpRequest(req, res);
          return;
        }
        if (
          (req.method === 'GET' || req.method === 'POST') &&
          req.url &&
          req.url.startsWith('/api/chess/import')
        ) {
          void handleChessImportHttpRequest(req, res);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), chessTutorTtsPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
