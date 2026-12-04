import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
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

test('stores only a one-way digest of session tokens', () => {
  const token = 'random-session-token';
  assert.notEqual(hashSessionToken(token), token);
  assert.equal(hashSessionToken(token), hashSessionToken(token));
});
