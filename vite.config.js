import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import aiStatusHandler from './api/ai-status.js';
import aiNailAnalysisHandler from './api/ai-nail-analysis.js';
import aiChatHandler from './api/ai-chat.js';

// dhanish — 30-12-2026: Delegate Vite dev /api/* middleware to the same Vercel serverless handlers
function aiStylistApiPlugin() {
  return {
    name: 'ai-stylist-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname === '/api/ai-status') {
          await aiStatusHandler(req, res);
          return;
        }
        if (pathname === '/api/ai-nail-analysis') {
          await aiNailAnalysisHandler(req, res);
          return;
        }
        if (pathname === '/api/ai-chat') {
          await aiChatHandler(req, res);
          return;
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    aiStylistApiPlugin(),
  ],
});
