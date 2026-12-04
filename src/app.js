import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import ownerRoutes from './routes/owner.js';
import adminRoutes from './routes/admin.js';
import { errorHandler } from './lib/http.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors());
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('tiny'));

  app.get('/', (_req, res) => res.json({ name: 'Afé API', docs: '/api/health' }));
  app.use('/api', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/owner', ownerRoutes);
  app.use('/api/admin', adminRoutes);
  app.use((_req, res) => res.status(404).json({ error: 'Route introuvable' }));
  app.use(errorHandler);
  return app;
}
