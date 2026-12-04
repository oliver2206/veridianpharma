# Veridian Rx

Pharmacy inventory and point-of-sale app built with React, Express, Firebase Authentication, and MongoDB Atlas.

View the app in AI Studio: https://ai.studio/apps/6fa2fe52-ca18-4ec9-8057-6fc3f7630f67

## Run locally

**Prerequisites:** Node.js and access to a MongoDB Atlas cluster.

1. Install dependencies with `bun install`.
2. Copy `.env.example` to `.env` and set `MONGODB_URI`, `FIREBASE_PROJECT_ID`, and `GEMINI_API_KEY`.
3. Configure Firebase Admin Application Default Credentials for the same Firebase project. For local development, sign in with `gcloud auth application-default login`; in production, use the hosting platform's service identity rather than a downloaded service-account key.
4. Add the application server's outbound IP to the Atlas network access list and create a database user with access only to the app database.
5. Start the app with `npm run dev`.

The MongoDB connection is server-only. Never prefix `MONGODB_URI` with `VITE_` or put it in browser code. The optional `MONGODB_DB_NAME` defaults to `veridianpharma`.

Firebase is retained only for user sign-in and email verification. Pharmacy data is accessed through authenticated Express endpoints and stored in MongoDB collections for `medicines`, `sales`, `staff`, `staffInvites`, and `alertAcks`. The API verifies Firebase ID tokens on the server and applies staff/admin permissions before reading or writing records. Sales checkout uses a MongoDB transaction to keep stock changes and receipts consistent; MongoDB Atlas clusters support transactions.

No Firestore data is imported. The MongoDB database starts empty; use the app's sample-data action if you want demo records.

## Build and checks

- `npm run build` creates the production frontend bundle.
- `npm run lint` runs the TypeScript check.
- `npm test` runs the API authentication tests.
