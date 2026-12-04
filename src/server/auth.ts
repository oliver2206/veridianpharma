import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Db, Document } from 'mongodb';
import type { StaffMember } from '../types/pharmacy';

const SESSION_COOKIE = 'veridian_session';
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 7;
const SCRYPT_COST = 32768;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const SCRYPT_KEY_LENGTH = 64;

export interface AuthenticatedIdentity {
  uid: string;
  email: string;
  name: string;
  email_verified: true;
}

declare global {
  namespace Express {
    interface Request {
      identity?: AuthenticatedIdentity;
      staff?: StaffMember;
    }
  }
}

export type SessionResolver = (sessionToken: string) => Promise<AuthenticatedIdentity | null>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      {
        N: SCRYPT_COST,
        r: SCRYPT_BLOCK_SIZE,
        p: SCRYPT_PARALLELIZATION,
        maxmem: 64 * 1024 * 1024,
      },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(Buffer.from(derivedKey));
      }
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);
  return `scrypt$${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLELIZATION}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  const [algorithm, cost, blockSize, parallelization, saltHex, keyHex] = encodedHash.split('$');
  if (
    algorithm !== 'scrypt' ||
    Number(cost) !== SCRYPT_COST ||
    Number(blockSize) !== SCRYPT_BLOCK_SIZE ||
    Number(parallelization) !== SCRYPT_PARALLELIZATION ||
    !/^[a-f0-9]{32}$/i.test(saltHex || '') ||
    !/^[a-f0-9]{128}$/i.test(keyHex || '')
  ) {
    return false;
  }

  const expectedKey = Buffer.from(keyHex, 'hex');
  const actualKey = await derivePasswordKey(password, Buffer.from(saltHex, 'hex'));
  return timingSafeEqual(actualKey, expectedKey);
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function getBootstrapAdminEmail(): string {
  return (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
}

export function readSessionCookie(req: Request): string | null {
  const cookies = req.headers.cookie?.split(';') || [];
  for (const cookie of cookies) {
    const [name, ...valueParts] = cookie.trim().split('=');
    if (name === SESSION_COOKIE) return valueParts.join('=') || null;
  }
  return null;
}

export function setSessionCookie(res: Response, token: string): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_LIFETIME_SECONDS}${secure}`
  );
}

export function clearSessionCookie(res: Response): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
  );
}

export function validateRequestOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.header('origin');
  const appUrl = process.env.APP_URL;
  if (origin && appUrl) {
    try {
      if (new URL(origin).origin !== new URL(appUrl).origin) {
        res.status(403).json({ error: 'Request origin is not allowed.' });
        return;
      }
    } catch {
      res.status(500).json({ error: 'APP_URL is not configured correctly.' });
      return;
    }
  }
  next();
}

export function createAuthMiddleware(resolveSession: SessionResolver): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = readSessionCookie(req);
    if (!token) {
      res.status(401).json({ error: 'Sign in is required.' });
      return;
    }

    try {
      const identity = await resolveSession(token);
      if (!identity) {
        res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
        return;
      }
      req.identity = identity;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function createDatabaseSessionResolver(database: Db): SessionResolver {
  return async (token) => {
    const now = new Date();
    const session = await database
      .collection<Document & { _id: string; uid: string; expiresAt: Date }>('sessions')
      .findOne({ _id: hashSessionToken(token), expiresAt: { $gt: now } });
    if (!session) return null;

    const user = await database
      .collection<Document & { uid: string; email: string; displayName: string; emailVerified: boolean }>('authUsers')
      .findOne({ uid: session.uid });
    if (!user?.emailVerified) return null;

    return {
      uid: user.uid,
      email: user.email,
      name: user.displayName,
      email_verified: true,
    };
  };
}

export async function loadActiveStaff(
  req: Request,
  database: Db,
  next: NextFunction
): Promise<void> {
  const identity = req.identity;
  if (!identity) throw new ApiError(401, 'Sign in is required.');

  const staff = await database
    .collection<StaffMember & Document & { _id: string }>('staff')
    .findOne({ uid: identity.uid });

  if (staff?.active && (staff.role === 'admin' || staff.role === 'seller')) {
    req.staff = staff;
    next();
    return;
  }

  if (identity.email === getBootstrapAdminEmail()) {
    req.staff = {
      uid: identity.uid,
      email: identity.email,
      displayName: staff?.displayName || identity.name || 'Pharmacy Administrator',
      role: 'admin',
      active: true,
    };
    next();
    return;
  }

  throw new ApiError(403, 'An active pharmacy staff profile is required.');
}

export function requireAdmin(req: Request): StaffMember {
  if (req.staff?.role !== 'admin') {
    throw new ApiError(403, 'Administrator access is required.');
  }
  return req.staff;
}

export function asyncHandler(
  handler: (req: Request, res: Response) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}
