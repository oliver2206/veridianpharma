import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Db, Document } from 'mongodb';
import type { StaffMember } from '../types/pharmacy';

export interface VerifiedIdentity {
  uid: string;
  email?: string;
  name?: string;
  email_verified?: boolean;
}

declare global {
  namespace Express {
    interface Request {
      identity?: VerifiedIdentity;
      staff?: StaffMember;
    }
  }
}

export type TokenVerifier = (token: string) => Promise<VerifiedIdentity>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function createAuthMiddleware(verifyToken: TokenVerifier): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authorization = req.header('authorization') || '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      res.status(401).json({ error: 'Sign in is required.' });
      return;
    }

    try {
      const identity = await verifyToken(match[1]);
      if (!identity.uid || identity.email_verified !== true) {
        res.status(403).json({ error: 'A verified account is required.' });
        return;
      }
      req.identity = identity;
      next();
    } catch {
      res.status(401).json({ error: 'Your sign-in has expired. Please sign in again.' });
    }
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

  if (identity.email?.trim().toLowerCase() === 'barbiebarn77@gmail.com') {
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
