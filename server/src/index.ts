import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase } from './db/database.ts';
import { authRoutes } from './routes/authRoutes.ts';
import { portfolioRoutes } from './routes/portfolioRoutes.ts';
import { transactionRoutes } from './routes/transactionRoutes.ts';
import { debtRoutes } from './routes/debtRoutes.ts';
import { insuranceRoutes } from './routes/insuranceRoutes.ts';
import { goalRoutes } from './routes/goalRoutes.ts';
import { calendarRoutes } from './routes/calendarRoutes.ts';
import { lifeosRoutes } from './routes/lifeosRoutes.ts';
import { communityRoutes } from './routes/communityRoutes.ts';
import { userSyncRoutes } from './routes/userSyncRoutes.ts';
import { adminRoutes } from './routes/adminRoutes.ts';
import { aiRoutes } from './routes/aiRoutes.ts';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Security & CORS Middlewares
const allowedOrigins = new Set(
  [
    ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()) : []),
    'https://lifeos-command-centre.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:4173',
    'http://127.0.0.1:5173',
    'capacitor://localhost',
    'http://localhost',
    'https://localhost',
  ].filter(Boolean)
);

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
  next();
});

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed by CORS policy'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// Lightweight in-memory rate limiter for auth / AI / sync endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ success: false, message: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// Request logger
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'UP',
    name: 'LifeOS Command Centre Backend API',
    database: 'SQLite 3 (sql.js WASM engine)',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Mount Routes
app.use('/api/auth', rateLimit(40, 60_000), authRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/debts', debtRoutes);
app.use('/api/policies', insuranceRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/lifeos', lifeosRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/user', rateLimit(60, 60_000), userSyncRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', rateLimit(30, 60_000), aiRoutes);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.url} not found.` });
});

// Global error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server Error]', err);
  const isProd = process.env.NODE_ENV === 'production';
  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
    ...(isProd ? {} : { error: err?.message }),
  });
});

// Boot Database & Launch Server
async function startServer() {
  try {
    await initDatabase();
    app.listen(PORT, () => {
      console.log(`=======================================================`);
      console.log(`🚀 LifeOS Backend API running on http://localhost:${PORT}`);
      console.log(`📁 Database: SQLite persistent engine via sql.js`);
      console.log(`🏥 Health check: http://localhost:${PORT}/api/health`);
      console.log(`=======================================================`);
    });
  } catch (err) {
    console.error('Fatal: Failed to initialize backend server:', err);
    process.exit(1);
  }
}

startServer();
