import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';

export const app = createApp();

export async function setupTestDb(mode = 'demo') {
  process.env.NODE_ENV = 'test';
  await connectDatabase();
  await seedDatabase({ force: true, mode });
}

export async function teardownTestDb() {
  await disconnectDatabase();
}

export async function loginAs(email, password = 'password123', totpCode = null) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  if (res.body.data?.requires2FA) {
    const code = totpCode || '123456';
    const vRes = await agent.post('/api/v1/auth/2fa/verify').send({ code });
    if (vRes.status !== 200) {
      throw new Error(`2FA failed for ${email}: ${vRes.status} ${JSON.stringify(vRes.body)}`);
    }
  }
  return agent;
}
