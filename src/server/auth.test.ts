import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import type { Db } from 'mongodb';
import { createAuthRouter, ensureBootstrapAdmin } from './authApi';
import { authRequest } from '../services/authClient';
import {
  createAuthMiddleware,
  hashPassword,
  hashSessionToken,
  validateRequestOrigin,
  verifyPassword,
} from './auth';

async function requestWithCookie(token?: string, origin?: string) {
  const app = express();
  app.get(
    '/private',
    validateRequestOrigin,
    createAuthMiddleware(async (value) => {
      if (value !== 'valid-session') return null;
      return {
        uid: 'staff-1',
        email: 'staff@example.com',
        name: 'Pharmacy Staff',
        email_verified: true,
      };
    }),
    (req, res) => res.json({ uid: req.identity?.uid })
  );

  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/private`, {
      headers: {
        ...(token ? { Cookie: `veridian_session=${token}` } : {}),
        ...(origin ? { Origin: origin } : {}),
      },
    });
    return { response, server };
  } catch (error) {
    server.close();
    throw error;
  }
}

test('rejects requests without a MongoDB session cookie', async () => {
  const { response, server } = await requestWithCookie();
  try {
    assert.equal(response.status, 401);
    await response.text();
  } finally {
    server.close();
  }
});

test('rejects unknown session tokens', async () => {
  const { response, server } = await requestWithCookie('invalid-session');
  try {
    assert.equal(response.status, 401);
    await response.text();
  } finally {
    server.close();
  }
});

test('passes the authenticated identity to protected handlers', async () => {
  const { response, server } = await requestWithCookie('valid-session');
  try {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { uid: 'staff-1' });
  } finally {
    server.close();
  }
});

test('rejects browser requests from a different origin', async () => {
  const previousAppUrl = process.env.APP_URL;
  process.env.APP_URL = 'https://app.example.com';
  const { response, server } = await requestWithCookie(
    'valid-session',
    'https://attacker.example'
  );
  try {
    assert.equal(response.status, 403);
    await response.text();
  } finally {
    server.close();
    if (previousAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousAppUrl;
  }
});

test('hashes passwords with unique salts and verifies only the matching password', async () => {
  const firstHash = await hashPassword('a-secure-password');
  const secondHash = await hashPassword('a-secure-password');
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('a-secure-password', firstHash), true);
  assert.equal(await verifyPassword('incorrect-password', firstHash), false);
  assert.equal(await verifyPassword('a-secure-password', 'invalid-hash'), false);
});

test('changes password only after verifying the current password and revokes other sessions', async () => {
  const sessionToken = 'current-password-session';
  const currentSessionId = hashSessionToken(sessionToken);
  const user = {
    _id: 'staff-1',
    uid: 'staff-1',
    email: 'staff@example.com',
    displayName: 'Pharmacy Staff',
    passwordHash: await hashPassword('current-password-123'),
    emailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const sessions = [
    { _id: currentSessionId, uid: user.uid, expiresAt: new Date(Date.now() + 60_000) },
    { _id: hashSessionToken('other-session'), uid: user.uid, expiresAt: new Date(Date.now() + 60_000) },
  ];
  const collections = {
    authUsers: {
      findOne: async (filter: { uid?: string }) => filter.uid === user.uid ? user : null,
      updateOne: async (
        filter: { uid: string; passwordHash: string },
        update: { $set: { passwordHash: string; updatedAt: Date } }
      ) => {
        if (filter.uid !== user.uid || filter.passwordHash !== user.passwordHash) {
          return { matchedCount: 0 };
        }
        user.passwordHash = update.$set.passwordHash;
        user.updatedAt = update.$set.updatedAt;
        return { matchedCount: 1 };
      },
    },
    sessions: {
      findOne: async (filter: { _id: string; expiresAt: { $gt: Date } }) =>
        sessions.find(
          (session) => session._id === filter._id && session.expiresAt > filter.expiresAt.$gt
        ) ?? null,
      deleteMany: async (filter: { uid: string; _id?: { $ne: string } }) => {
        const remaining = sessions.filter(
          (session) =>
            session.uid !== filter.uid ||
            (filter._id?.$ne !== undefined && session._id === filter._id.$ne)
        );
        sessions.splice(0, sessions.length, ...remaining);
        return { deletedCount: 2 - remaining.length };
      },
    },
    authTokens: {},
  };
  const database = {
    collection: (name: keyof typeof collections) => collections[name],
  } as unknown as Db;
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter(database));

  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  try {
    const request = (currentPassword: string) =>
      fetch(`http://127.0.0.1:${address.port}/api/auth/password/change`, {
        method: 'POST',
        headers: {
          Cookie: `veridian_session=${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ currentPassword, newPassword: 'new-password-456' }),
      });

    const rejected = await request('incorrect-current-password');
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), { error: 'Current password is incorrect.' });
    assert.equal(await verifyPassword('current-password-123', user.passwordHash), true);

    const accepted = await request('current-password-123');
    assert.equal(accepted.status, 200);
    assert.equal(await verifyPassword('new-password-456', user.passwordHash), true);
    assert.deepEqual(sessions.map((session) => session._id), [currentSessionId]);
  } finally {
    server.close();
  }
});

test('stores only a one-way digest of session tokens', () => {
  const token = 'random-session-token';
  assert.notEqual(hashSessionToken(token), token);
  assert.equal(hashSessionToken(token), hashSessionToken(token));
});

test('shows an actionable error when the auth API responds with an HTML fallback', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('<!doctype html>', {
    status: 404,
    headers: { 'Content-Type': 'text/html' },
  });
  try {
    await assert.rejects(
      authRequest('/register', { email: 'preview@example.invalid' }),
      /authentication service is unavailable at this address/i
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

type MemoryDocument = Record<string, unknown> & { _id: string };

function matches(document: MemoryDocument, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = document[key];
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      const operators = expected as Record<string, unknown>;
      if ('$gt' in operators) {
        return actual instanceof Date &&
          operators.$gt instanceof Date &&
          actual > operators.$gt;
      }
      if ('$ne' in operators) return actual !== operators.$ne;
      if ('$in' in operators) {
        return Array.isArray(operators.$in) && operators.$in.includes(actual);
      }
    }
    return actual === expected;
  });
}

class MemoryAuthCollection {
  private readonly documents = new Map<string, MemoryDocument>();

  async findOne(filter: Record<string, unknown>): Promise<MemoryDocument | null> {
    const found = [...this.documents.values()].find((document) => matches(document, filter));
    return found ? structuredClone(found) : null;
  }

  async insertOne(document: MemoryDocument) {
    if (this.documents.has(document._id)) {
      throw Object.assign(new Error('Duplicate key'), { code: 11000 });
    }
    this.documents.set(document._id, structuredClone(document));
    return { acknowledged: true, insertedId: document._id };
  }

  async updateOne(
    filter: Record<string, unknown>,
    update: { $set: Record<string, unknown> }
  ) {
    const found = [...this.documents.values()].find((document) => matches(document, filter));
    if (!found) return { matchedCount: 0, modifiedCount: 0 };
    this.documents.set(found._id, { ...found, ...structuredClone(update.$set) });
    return { matchedCount: 1, modifiedCount: 1 };
  }

  async deleteOne(filter: Record<string, unknown>) {
    const found = [...this.documents.values()].find((document) => matches(document, filter));
    if (!found) return { deletedCount: 0 };
    this.documents.delete(found._id);
    return { deletedCount: 1 };
  }

  async deleteMany(filter: Record<string, unknown>) {
    const found = [...this.documents.values()].filter((document) => matches(document, filter));
    for (const document of found) this.documents.delete(document._id);
    return { deletedCount: found.length };
  }
}

function createMemoryAuthDatabase() {
  const collections = new Map<string, MemoryAuthCollection>();
  const database = {
    collection(name: string) {
      let collection = collections.get(name);
      if (!collection) {
        collection = new MemoryAuthCollection();
        collections.set(name, collection);
      }
      return collection;
    },
  } as unknown as Db;
  return {
    database,
    collection(name: string) {
      return database.collection(name) as unknown as MemoryAuthCollection;
    },
  };
}

test('stores bootstrap and registered accounts in Mongo-compatible collections and signs in after verification', async () => {
  const originalAdminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const originalAdminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'admin@example.com';
  process.env.BOOTSTRAP_ADMIN_PASSWORD = 'bootstrap-password-123';

  const { database, collection } = createMemoryAuthDatabase();
  let verificationToken = '';
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuthRouter(database, {
    assertConfigured: async () => {},
    sendVerificationEmail: async (_email, token) => {
      verificationToken = token;
    },
    sendPasswordResetEmail: async () => {},
  }));
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  const post = (path: string, body: Record<string, string>, cookie?: string) =>
    fetch(`http://127.0.0.1:${address.port}/api/auth${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    });

  try {
    await ensureBootstrapAdmin(database);
    const adminRecord = await collection('authUsers').findOne({ email: 'admin@example.com' });
    assert.ok(adminRecord);
    assert.equal(
      await verifyPassword('bootstrap-password-123', String(adminRecord.passwordHash)),
      true
    );

    const adminLogin = await post('/login', {
      email: 'admin@example.com',
      password: 'bootstrap-password-123',
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get('set-cookie')?.split(';')[0];
    assert.match(adminCookie || '', /^veridian_session=.+/);

    const registration = await post('/register', {
      email: 'seller@example.com',
      password: 'seller-password-123',
      displayName: 'Sample Seller',
    });
    assert.equal(registration.status, 201);
    assert.ok(verificationToken);

    const sellerRecord = await collection('authUsers').findOne({ email: 'seller@example.com' });
    assert.ok(sellerRecord);
    assert.equal(sellerRecord.emailVerified, false);
    assert.equal(
      await verifyPassword('seller-password-123', String(sellerRecord.passwordHash)),
      true
    );

    const beforeVerification = await post('/login', {
      email: 'seller@example.com',
      password: 'seller-password-123',
    });
    assert.equal(beforeVerification.status, 403);

    const verification = await post('/verify-email', { token: verificationToken });
    assert.equal(verification.status, 200);
    assert.equal(
      (await collection('authUsers').findOne({ email: 'seller@example.com' }))?.emailVerified,
      true
    );

    const sellerLogin = await post('/login', {
      email: 'seller@example.com',
      password: 'seller-password-123',
    });
    assert.equal(sellerLogin.status, 200);
    const sellerCookie = sellerLogin.headers.get('set-cookie')?.split(';')[0];
    assert.match(sellerCookie || '', /^veridian_session=.+/);

    const session = await fetch(`http://127.0.0.1:${address.port}/api/auth/session`, {
      headers: { Cookie: sellerCookie || '' },
    });
    assert.deepEqual(await session.json(), {
      user: {
        uid: sellerRecord.uid,
        email: 'seller@example.com',
        displayName: 'Sample Seller',
      },
    });
    const storedSession = await collection('sessions').findOne({ uid: sellerRecord.uid });
    const rawSessionToken = sellerCookie?.split('=')[1];
    assert.ok(storedSession);
    assert.ok(rawSessionToken);
    assert.equal(storedSession._id, hashSessionToken(rawSessionToken));
  } finally {
    server.close();
    if (originalAdminEmail === undefined) delete process.env.BOOTSTRAP_ADMIN_EMAIL;
    else process.env.BOOTSTRAP_ADMIN_EMAIL = originalAdminEmail;
    if (originalAdminPassword === undefined) delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    else process.env.BOOTSTRAP_ADMIN_PASSWORD = originalAdminPassword;
  }
});
