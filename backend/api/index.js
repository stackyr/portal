import { connectDatabase } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';

const app = createApp();
let seedPromise = null;

async function ensureBootstrap() {
  await connectDatabase();
  if (env.AUTO_SEED_ON_EMPTY && !seedPromise) {
    seedPromise = seedDatabase({ force: false, mode: 'fresh' }).catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  if (seedPromise) {
    await seedPromise;
  }
}

function applyFallbackCors(req, res) {
  const origin = req.headers.origin;
  if (origin && env.corsOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
}

export default async function handler(req, res) {
  if (req.method !== 'OPTIONS') {
    try {
      await ensureBootstrap();
    } catch (err) {
      console.error('[STACKYR Vercel Bootstrap Error]', err);
      applyFallbackCors(req, res);
      return res.status(500).json({
        error: 'Database connection or initialization failed.',
        details: err?.message || 'Unknown error',
      });
    }
  }
  return app(req, res);
}
