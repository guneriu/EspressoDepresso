import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const LOCAL_SYNC_FILE = path.resolve(process.cwd(), '.puckyeah-data.json');

function createLocalSyncMiddleware() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const urlPath = req.url?.split('?')[0];
    if (urlPath !== '/api/local-sync') {
      next();
      return;
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    if (req.method === 'GET') {
      if (!fs.existsSync(LOCAL_SYNC_FILE)) {
        res.statusCode = 200;
        res.end(JSON.stringify({ empty: true }));
        return;
      }
      try {
        const raw = fs.readFileSync(LOCAL_SYNC_FILE, 'utf8');
        res.statusCode = 200;
        res.end(raw);
      } catch {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: 'read_failed' }));
      }
      return;
    }

    if (req.method === 'POST') {
      let body = '';
      req.on('data', (chunk: Buffer | string) => {
        body += chunk.toString();
        if (body.length > 15 * 1024 * 1024) {
          res.statusCode = 413;
          res.end(JSON.stringify({ error: 'payload_too_large' }));
          req.destroy();
        }
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (!parsed || !Array.isArray(parsed.beans) || !Array.isArray(parsed.shots)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: 'invalid_payload' }));
            return;
          }
          const payload = {
            version: 1,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
            equipment: parsed.equipment ?? null,
            beans: parsed.beans,
            shots: parsed.shots,
          };
          const tmpFile = `${LOCAL_SYNC_FILE}.tmp`;
          fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
          fs.renameSync(tmpFile, LOCAL_SYNC_FILE);
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, updatedAt: payload.updatedAt }));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'invalid_json' }));
        }
      });
      return;
    }

    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'method_not_allowed' }));
  };
}

function localSyncPlugin(): Plugin {
  return {
    name: 'puckyeah-local-lan-sync',
    configureServer(server) {
      server.middlewares.use(createLocalSyncMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createLocalSyncMiddleware());
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    localSyncPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.svg', 'pwa-192x192.svg', 'pwa-512x512.svg'],
      manifest: {
        name: 'EspressoDepresso — Espresso Dial-In Journal',
        short_name: 'EspressoDepresso',
        description: 'Fast, offline-first espresso shot logger & dial-in journal.',
        theme_color: '#0f1219',
        background_color: '#0f1219',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'pwa-192x192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: 'pwa-512x512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
