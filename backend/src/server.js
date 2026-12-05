import { connectDatabase, disconnectDatabase, getDatabaseMode } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { seedDatabase } from './seeds/seedDatabase.js';

let server = null;

async function start() {
  await connectDatabase();

  if (env.AUTO_SEED_ON_EMPTY) {
    const seedRes = await seedDatabase({ force: false });
    if (seedRes.seeded) {
      console.log(`[STACKYR] Seeded initial workspace dataset (${seedRes.users} users)`);
    }
  }

  const app = createApp();
  server = app.listen(env.PORT, () => {
    console.log(
      `[STACKYR Backend] Listening on http://localhost:${env.PORT}/api/v1 (${env.NODE_ENV}, ${getDatabaseMode()})`
    );
  });
}

async function shutdown(signal) {
  console.log(`[STACKYR] Received ${signal}, shutting down cleanly...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch(async (err) => {
  console.error('[STACKYR Startup Failed]', err);
  await disconnectDatabase();
  process.exit(1);
});
