import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

export async function connectDatabase(overrideUri = null) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const isTestEnv = process.env.NODE_ENV === 'test';
  let targetUri = overrideUri || (isTestEnv ? '' : env.MONGO_URI);

  const shouldUseMemory =
    !overrideUri && (isTestEnv || !targetUri || (env.USE_IN_MEMORY_DB && !env.MONGO_URI));

  if (shouldUseMemory) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    if (!memoryServer) {
      memoryServer = await MongoMemoryServer.create();
    }
    targetUri = memoryServer.getUri();
  }

  const hasExplicitDbName =
    Boolean(targetUri) && !/^mongodb(\+srv)?:\/\/[^/]+\/?(\?|$)/i.test(targetUri);

  mongoose.set('strictQuery', true);
  await mongoose.connect(targetUri, {
    autoIndex: true,
    ...(!shouldUseMemory && !hasExplicitDbName ? { dbName: 'stackyr_os' } : {}),
  });

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function getDatabaseMode() {
  return memoryServer ? 'in-memory-mongodb' : 'external-mongodb';
}
