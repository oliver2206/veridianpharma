import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { TokenVerifier } from './auth';

export const verifyFirebaseIdToken: TokenVerifier = async (token) => {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID is required to verify sign-in tokens.');
  }

  const app =
    getApps()[0] ||
    initializeApp({
      credential: applicationDefault(),
      projectId,
    });

  return getAuth(app).verifyIdToken(token);
};
