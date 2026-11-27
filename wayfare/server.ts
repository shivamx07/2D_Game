import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { initializeDatabase } from './server/database';
import { attachSessionMiddleware, csrfProtection } from './server/security';
import { createAuthRouter } from './server/routes/authRoutes';
import { createBookingRouter } from './server/routes/bookingRoutes';
import { createAdminRouter } from './server/routes/adminRoutes';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const db = initializeDatabase();

  // Attach server-side session & enforce CSRF checks on all API mutations
  app.use('/api', attachSessionMiddleware(db));
  app.use('/api', csrfProtection);

  // API routers
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api', createBookingRouter(db));
  app.use('/api/admin', createAdminRouter(db));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`WAYFARE server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WAYFARE server:', err);
  process.exit(1);
});
