import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from './seedDatabase.js';

const force = process.argv.includes('--force');

async function main() {
  await connectDatabase();
  const result = await seedDatabase({ force });
  console.log('[STACKYR Seed]', result);
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('[STACKYR Seed Error]', err);
  await disconnectDatabase();
  process.exit(1);
});
