import { randomBytes } from 'node:crypto';
import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Db, Document } from 'mongodb';
import { createEntityId } from '../lib/pharmacyUtils';
import {
  ApiError,
  asyncHandler,
  createAuthMiddleware,
  createDatabaseSessionResolver,
  createSessionToken,
  getBootstrapAdminEmail,
  hashPassword,
  hashSessionToken,
  readSessionCookie,
  setSessionCookie,
  clearSessionCookie,
  validateRequestOrigin,
  verifyPassword,
} from './auth';
import {
  assertEmailDeliveryConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './mailer';

const SESSION_LIFETIME_MS = 1000 * 60 * 60 * 24 * 7;
const VERIFICATION_LIFETIME_MS = 1000 * 60 * 60 * 24;
const RESET_LIFETIME_MS = 1000 * 60 * 60;
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUMMY_PASSWORD_HASH = hashPassword('not-a-real-account-password');

interface AuthEmailService {
  assertConfigured(): Promise<void>;
  sendVerificationEmail(email: string, token: string): Promise<void>;
  sendPasswordResetEmail(email: string, token: string): Promise<void>;
}

const defaultEmailService: AuthEmailService = {
  assertConfigured: assertEmailDeliveryConfigured,
  sendVerificationEmail,
  sendPasswordResetEmail,
};

interface AuthUser extends Document {
  _id: string;
  uid: string;
  email: string;
  displayName: string;
  passwordHash: string;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface AuthToken extends Document {
  _id: string;
  uid: string;
  kind: 'verify-email' | 'reset-password';
  expiresAt: Date;
  createdAt: Date;
}

interface AuthSession extends Document {
  _id: string;
  uid: string;
  expiresAt: Date;
  createdAt: Date;
}

function getBody(req: Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new ApiError(400, 'A JSON object is required.');
  }
  return req.body as Record<string, unknown>;
}

function getEmail(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError(400, 'Enter a valid email address.');
  const email = value.trim().toLowerCase();
  if (email.length > 200 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError(400, 'Enter a valid email address.');
  }
  return email;
}

function getPassword(value: unknown, minLength = MIN_PASSWORD_LENGTH): string {
  if (
    typeof value !== 'string' ||
    value.length < minLength ||
    value.length > MAX_PASSWORD_LENGTH
  ) {
    throw new ApiError(
      400,
      `Password must be between ${minLength} and ${MAX_PASSWORD_LENGTH} characters.`
    );
  }
  return value;
}

function createRawToken(): string {
  return randomBytes(32).toString('base64url');
}

function createTokenDocument(uid: string, kind: AuthToken['kind'], lifetimeMs: number): {
  rawToken: string;
  document: AuthToken;
} {
  const rawToken = createRawToken();
  const now = new Date();
  return {
    rawToken,
    document: {
      _id: hashSessionToken(rawToken),
      uid,
      kind,
      expiresAt: new Date(now.getTime() + lifetimeMs),
      createdAt: now,
    },
  };
}

function publicUser(user: AuthUser) {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

export async function ensureBootstrapAdmin(database: Db): Promise<void> {
  const email = getBootstrapAdminEmail();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be configured as a valid email address.');
  }
  if (!password || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`BOOTSTRAP_ADMIN_PASSWORD must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`);
  }

  const users = database.collection<AuthUser>('authUsers');
  if (await users.findOne({ email })) return;

  const now = new Date();
  const uid = createEntityId('usr');
  try {
    await users.insertOne({
      _id: uid,
      uid,
      email,
      displayName: 'Pharmacy Administrator',
      passwordHash: await hashPassword(password),
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000 &&
      await users.findOne({ email }, { projection: { _id: 1 } })
    ) {
      return;
    }
    throw error;
  }
}

export function createAuthRouter(
  database: Db,
  emailService: AuthEmailService = defaultEmailService
): Router {
  const router = Router();
  const users = database.collection<AuthUser>('authUsers');
  const tokens = database.collection<AuthToken>('authTokens');
  const sessions = database.collection<AuthSession>('sessions');
  const resolveSession = createDatabaseSessionResolver(database);

  router.use(validateRequestOrigin);

  const authAttemptLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Try again later.' },
  });
  router.use(
    ['/login', '/register', '/resend-verification', '/password-reset/request', '/password/change'],
    authAttemptLimiter
  );

  router.get('/session', asyncHandler(async (req, res) => {
    const token = readSessionCookie(req);
    const identity = token ? await resolveSession(token) : null;
    res.json({
      user: identity
        ? { uid: identity.uid, email: identity.email, displayName: identity.name }
        : null,
    });
  }));

  router.post('/register', asyncHandler(async (req, res) => {
    const body = getBody(req);
    const email = getEmail(body.email);
    const password = getPassword(body.password);
    if (typeof body.displayName !== 'string' || !body.displayName.trim()) {
      throw new ApiError(400, 'Enter your staff display name.');
    }
    const displayName = body.displayName.trim();
    if (displayName.length > 100) throw new ApiError(400, 'Display name must be 100 characters or fewer.');
    if (email === getBootstrapAdminEmail()) {
      throw new ApiError(409, 'This administrator account is already provisioned.');
    }
    await emailService.assertConfigured();
    if (await users.findOne({ email }, { projection: { _id: 1 } })) {
      throw new ApiError(409, 'An account with this email already exists.');
    }

    const now = new Date();
    const uid = createEntityId('usr');
    const user: AuthUser = {
      _id: uid,
      uid,
      email,
      displayName,
      passwordHash: await hashPassword(password),
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await users.insertOne(user);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ApiError(409, 'An account with this email already exists.');
      }
      throw error;
    }

    const { rawToken, document } = createTokenDocument(uid, 'verify-email', VERIFICATION_LIFETIME_MS);
    try {
      await tokens.insertOne(document);
      await emailService.sendVerificationEmail(email, rawToken);
    } catch (error) {
      await Promise.all([
        tokens.deleteOne({ _id: document._id }),
        users.deleteOne({ uid }),
      ]);
      throw error;
    }

    res.status(201).json({ message: 'Check your email for a verification link before signing in.' });
  }));

  router.post('/login', asyncHandler(async (req, res) => {
    const body = getBody(req);
    const email = getEmail(body.email);
    const password = getPassword(body.password, 1);
    const user = await users.findOne({ email });
    const passwordMatches = await verifyPassword(
      password,
      user?.passwordHash || await DUMMY_PASSWORD_HASH
    );
    if (!user || !passwordMatches) {
      throw new ApiError(401, 'Invalid email or password.');
    }
    if (!user.emailVerified) {
      throw new ApiError(403, 'Verify your email address before signing in.');
    }

    const token = createSessionToken();
    const now = new Date();
    await sessions.insertOne({
      _id: hashSessionToken(token),
      uid: user.uid,
      expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS),
      createdAt: now,
    });
    setSessionCookie(res, token);
    res.json({ user: publicUser(user) });
  }));

  router.post('/logout', asyncHandler(async (req, res) => {
    const token = readSessionCookie(req);
    if (token) await sessions.deleteOne({ _id: hashSessionToken(token) });
    clearSessionCookie(res);
    res.status(204).end();
  }));

  router.post('/password/change', createAuthMiddleware(resolveSession), asyncHandler(async (req, res) => {
    const identity = req.identity;
    if (!identity) throw new ApiError(401, 'Sign in is required.');
    const body = getBody(req);
    const currentPassword = getPassword(body.currentPassword, 1);
    const newPassword = getPassword(body.newPassword);
    if (currentPassword === newPassword) {
      throw new ApiError(400, 'Choose a new password that differs from your current password.');
    }

    const user = await users.findOne({ uid: identity.uid });
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'Current password is incorrect.');
    }

    const result = await users.updateOne(
      { uid: identity.uid, passwordHash: user.passwordHash },
      { $set: { passwordHash: await hashPassword(newPassword), updatedAt: new Date() } }
    );
    if (result.matchedCount !== 1) {
      throw new ApiError(409, 'Your password changed before this request completed. Try again.');
    }

    const sessionToken = readSessionCookie(req);
    if (sessionToken) {
      await sessions.deleteMany({
        uid: identity.uid,
        _id: { $ne: hashSessionToken(sessionToken) },
      });
    }
    res.json({ message: 'Password changed. Other signed-in sessions have been signed out.' });
  }));

  router.post('/verify-email', asyncHandler(async (req, res) => {
    const body = getBody(req);
    const token = typeof body.token === 'string' ? body.token : '';
    if (!token) throw new ApiError(400, 'Verification link is invalid or expired.');
    const tokenId = hashSessionToken(token);
    const record = await tokens.findOne({
      _id: tokenId,
      kind: 'verify-email',
      expiresAt: { $gt: new Date() },
    });
    if (!record) throw new ApiError(400, 'Verification link is invalid or expired.');
    await tokens.deleteOne({ _id: tokenId, kind: 'verify-email' });
    const result = await users.updateOne(
      { uid: record.uid },
      { $set: { emailVerified: true, updatedAt: new Date() } }
    );
    if (result.matchedCount !== 1) throw new ApiError(400, 'Verification link is invalid or expired.');
    res.json({ message: 'Email verified. You can now sign in.' });
  }));

  router.post('/resend-verification', asyncHandler(async (req, res) => {
    const email = getEmail(getBody(req).email);
    const user = await users.findOne({ email });
    if (!user || user.emailVerified) {
      res.json({ message: 'If that account needs verification, a link will be sent.' });
      return;
    }
    await emailService.assertConfigured();
    await tokens.deleteMany({ uid: user.uid, kind: 'verify-email' });
    const { rawToken, document } = createTokenDocument(user.uid, 'verify-email', VERIFICATION_LIFETIME_MS);
    await tokens.insertOne(document);
    try {
      await emailService.sendVerificationEmail(email, rawToken);
    } catch (error) {
      await tokens.deleteOne({ _id: document._id });
      throw error;
    }
    res.json({ message: 'If that account needs verification, a link will be sent.' });
  }));

  router.post('/password-reset/request', asyncHandler(async (req, res) => {
    const email = getEmail(getBody(req).email);
    const user = await users.findOne({ email });
    if (!user) {
      res.json({ message: 'If an account exists for that email, a reset link will be sent.' });
      return;
    }
    await emailService.assertConfigured();
    await tokens.deleteMany({ uid: user.uid, kind: 'reset-password' });
    const { rawToken, document } = createTokenDocument(user.uid, 'reset-password', RESET_LIFETIME_MS);
    await tokens.insertOne(document);
    try {
      await emailService.sendPasswordResetEmail(email, rawToken);
    } catch (error) {
      await tokens.deleteOne({ _id: document._id });
      throw error;
    }
    res.json({ message: 'If an account exists for that email, a reset link will be sent.' });
  }));

  router.post('/password-reset/confirm', asyncHandler(async (req, res) => {
    const body = getBody(req);
    const token = typeof body.token === 'string' ? body.token : '';
    if (!token) throw new ApiError(400, 'Password reset link is invalid or expired.');
    const newPassword = getPassword(body.password);
    const tokenId = hashSessionToken(token);
    const record = await tokens.findOne({
      _id: tokenId,
      kind: 'reset-password',
      expiresAt: { $gt: new Date() },
    });
    if (!record) throw new ApiError(400, 'Password reset link is invalid or expired.');
    const consumed = await tokens.deleteOne({ _id: tokenId, kind: 'reset-password' });
    if (consumed.deletedCount !== 1) throw new ApiError(400, 'Password reset link is invalid or expired.');

    const result = await users.updateOne(
      { uid: record.uid },
      { $set: { passwordHash: await hashPassword(newPassword), updatedAt: new Date() } }
    );
    if (result.matchedCount !== 1) throw new ApiError(400, 'Password reset link is invalid or expired.');
    await sessions.deleteMany({ uid: record.uid });
    clearSessionCookie(res);
    res.json({ message: 'Password updated. Sign in with your new password.' });
  }));

  router.use((error: unknown, _req: Request, res: import('express').Response, _next: import('express').NextFunction) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('Authentication API request failed:', error);
    res.status(500).json({ error: 'The request could not be completed. Please try again.' });
  });

  return router;
}
