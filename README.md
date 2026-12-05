# Veridian Rx

Pharmacy inventory and point-of-sale app built with React, Express, and MongoDB Atlas.

## Standalone Next.js authentication app

A separate Supabase email/password authentication app lives in [`next-auth/`](next-auth/README.md). It does not replace this Vite/MongoDB application.

View the app in AI Studio: https://ai.studio/apps/6fa2fe52-ca18-4ec9-8057-6fc3f7630f67

## Run locally

**Prerequisites:** Node.js and access to a MongoDB Atlas cluster.

1. Install dependencies with `bun install`.
2. Copy `.env.example` to `.env` and configure `MONGODB_URI`, `BOOTSTRAP_ADMIN_PASSWORD`, `APP_URL`, and `GEMINI_API_KEY`.
3. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` for verification and password-reset emails.
4. Add the application server's outbound IP to the Atlas network access list and create a database user with access only to the app database.
5. Start the app with `npm run dev`.

The MongoDB connection is server-only. Never prefix `MONGODB_URI` with `VITE_` or put it in browser code. The optional `MONGODB_DB_NAME` defaults to `veridianpharma`.

All application data and authentication are stored in MongoDB. Express handles email/password registration, verification, sign-in, and password reset; only password hashes, hashed one-time tokens, and hashed session-token identifiers are stored. Sessions are held in HttpOnly cookies and verified on the server. The first startup provisions the administrator from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`; set the password as a deployment secret and never commit it. The default bootstrap email is `barbiebarn77@gmail.com`. Configure SMTP to enable staff registration, email verification, and password resets. Google sign-in is no longer available.

Pharmacy data is stored in MongoDB collections for `medicines`, `sales`, `staff`, `staffInvites`, and `alertAcks`. The API applies staff/admin permissions before reading or writing records. Sales checkout uses a MongoDB transaction to keep stock changes and receipts consistent; MongoDB Atlas clusters support transactions. No Firestore data or Firebase accounts are imported. Existing users must create accounts again; the MongoDB database starts empty, so use the app's sample-data action if you want demo records.

## Build and checks

- `npm run build` creates the production frontend bundle.
- `npm run lint` runs the TypeScript check.
- `npm test` runs the API authentication tests.
