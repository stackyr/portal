import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seedDatabase.js';

const force = process.argv.includes('--force');
const mode = process.argv.includes('--demo') ? 'demo' : 'fresh';

async function main() {
  await connectDatabase();
  const result = await seedDatabase({ force, mode });
  console.log('[STACKYR Seed]', result);
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[STACKYR Seed Error]', err);
  await disconnectDatabase();
  process.exit(1);
});
