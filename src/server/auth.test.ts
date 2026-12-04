import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { createAuthMiddleware } from './auth';

async function requestWithToken(token?: string) {
  const app = express();
  app.get(
    '/private',
    createAuthMiddleware(async (value) => {
      if (value === 'invalid') throw new Error('Invalid token');
      return {
        uid: 'staff-1',
        email: 'staff@example.com',
        email_verified: value === 'verified',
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
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return { response, server };
  } catch (error) {
    server.close();
    throw error;
  }
}

test('rejects requests without a bearer token', async () => {
  const { response, server } = await requestWithToken();
  try {
    assert.equal(response.status, 401);
    await response.text();
  } finally {
    server.close();
  }
});

test('rejects invalid ID tokens', async () => {
  const { response, server } = await requestWithToken('invalid');
  try {
    assert.equal(response.status, 401);
    await response.text();
  } finally {
    server.close();
  }
});

test('rejects accounts without verified email', async () => {
  const { response, server } = await requestWithToken('unverified');
  try {
    assert.equal(response.status, 403);
    await response.text();
  } finally {
    server.close();
  }
});

test('passes verified identity to protected handlers', async () => {
  const { response, server } = await requestWithToken('verified');
  try {
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { uid: 'staff-1' });
  } finally {
    server.close();
  }
});
