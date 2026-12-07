import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth } from './src/middleware/auth.ts';
import type { AuthRequest } from './src/middleware/auth.ts';
import {
  getShopSnapshotByOwnerUid,
  syncShopSnapshotForOwner,
} from './src/db/shopRepo.ts';
import type { ShopSnapshotPayload } from './src/db/shopRepo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isValidSnapshotBody(body: unknown): body is ShopSnapshotPayload {
  if (!body || typeof body !== 'object') return false;
  const candidate = body as Partial<ShopSnapshotPayload>;
  return Boolean(
    candidate.shop &&
      typeof candidate.shop.shopId === 'string' &&
      candidate.shop.shopId.trim().length > 0 &&
      typeof candidate.shop.shopName === 'string' &&
      candidate.settings &&
      typeof candidate.settings.shopId === 'string' &&
      Array.isArray(candidate.products) &&
      Array.isArray(candidate.customers) &&
      Array.isArray(candidate.bills) &&
      Array.isArray(candidate.payments) &&
      Array.isArray(candidate.stockMovements) &&
      Array.isArray(candidate.invoiceCounters) &&
      Array.isArray(candidate.heldBills)
  );
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/shop/snapshot', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const snapshot = await getShopSnapshotByOwnerUid(uid);
      return res.json({ snapshot });
    } catch (error) {
      console.error('GET /api/shop/snapshot failed:', error);
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load shop data.',
      });
    }
  });

  app.post('/api/shop/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!isValidSnapshotBody(req.body)) {
        return res.status(400).json({ error: 'Invalid shop sync payload.' });
      }
      const uid = req.user!.uid;
      const result = await syncShopSnapshotForOwner(uid, req.body);
      return res.json(result);
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN_SHOP_OWNERSHIP') {
        return res.status(403).json({
          error: 'This shop belongs to a different account.',
        });
      }
      console.error('POST /api/shop/sync failed:', error);
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to sync shop data.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BillEase server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
