import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import {
  handleProtectedVoiceHttpRequest,
  handleTtsHttpRequest,
  shutdownTtsWorker,
  warmTtsWorker,
} from './backend/ttsEngine.mjs';
import { handleChessImportHttpRequest } from './backend/chessImport.mjs';
import { handleDbApiHttpRequest } from './backend/dbHttpHandler.mjs';
import { isProtectedVoicePackPath } from './cloudflare/securityGuard.mjs';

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
        let pathname = '/';
        const safeReqUrl = String(req.url || '/').replace(/^[\\/]+/, '/');
        try {
          pathname = new URL(safeReqUrl, 'http://localhost').pathname;
        } catch {
          pathname = safeReqUrl;
        }
        if (isProtectedVoicePackPath(pathname)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Forbidden' }));
          return;
        }
        if (req.url && req.url.startsWith('/api/voice/')) {
          void handleProtectedVoiceHttpRequest(req, res);
          return;
        }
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
  build: {
    rollupOptions: {
      output: {
        manualChunks(rawId) {
          const id = rawId.replace(/\\/g, '/');
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/chess.js')) {
            return 'vendor-chess';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('/src/data/curriculum')) {
            return 'data-curriculum';
          }
          if (id.includes('/src/data/eloQuestions')) {
            return 'data-elo';
          }
          if (
            id.includes('/src/data/tacticalPuzzles') ||
            id.includes('/src/data/openingRepertoire') ||
            id.includes('/src/data/endgameDrills')
          ) {
            return 'data-practice';
          }
        },
      },
    },
  },
});
