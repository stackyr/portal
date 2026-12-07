import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;
let connectPromise = null;

export async function connectDatabase(overrideUri = null) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectPromise) {
    return connectPromise;
  }

  const isTestEnv = process.env.NODE_ENV === 'test';
  let targetUri = overrideUri || (isTestEnv ? '' : env.MONGO_URI);

  if (env.isVercel && !targetUri) {
    throw new Error('MONGO_URI environment variable is missing in Vercel project settings.');
  }

  const shouldUseMemory =
    !overrideUri && !env.isVercel && (isTestEnv || !targetUri || (env.USE_IN_MEMORY_DB && !env.MONGO_URI));

  connectPromise = (async () => {
    try {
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
        autoIndex: !(env.isProd || env.isVercel),
        maxPoolSize: 10,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 20000,
        ...(!shouldUseMemory && !hasExplicitDbName ? { dbName: 'stackyr_os' } : {}),
      });

      return mongoose.connection;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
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
