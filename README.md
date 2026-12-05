# Veridian Rx

Pharmacy inventory and point-of-sale app built with React, Express, and MongoDB Atlas.

View the app in AI Studio: https://ai.studio/apps/6fa2fe52-ca18-4ec9-8057-6fc3f7630f67

## Run locally

**Prerequisites:** Node.js and access to a MongoDB Atlas cluster.

1. Install dependencies with `bun install`.
2. Copy `.env.example` to `.env` and configure `MONGODB_URI`, `BOOTSTRAP_ADMIN_PASSWORD`, `APP_URL`, and `GEMINI_API_KEY`.
3. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` for verification and password-reset emails.
4. Add the application server's outbound IP to the Atlas network access list and create a database user with access only to the app database.
5. Start the app with `npm run dev`.

The MongoDB connection is server-only. Never prefix `MONGODB_URI` with `VITE_` or put it in browser code. The optional `MONGODB_DB_NAME` defaults to `veridianpharma`.

All application data and authentication are stored in MongoDB. Express handles email/password registration, verification, sign-in, password changes, and password resets; only password hashes, hashed one-time tokens, and hashed session-token identifiers are stored. Sessions are held in HttpOnly cookies and verified on the server. Staff can change a password from Account & Security after verifying the current password, or request a reset email if they cannot sign in. Password resets sign out existing sessions. The first startup provisions the administrator from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`; set the password as a deployment secret and never commit it. The default bootstrap email is `barbiebarn77@gmail.com`. Configure SMTP to enable staff registration, email verification, and password resets. Google sign-in is no longer available.

Inventory products are defined in `src/lib/seedData.ts` and loaded into the server's in-memory catalog at startup. Admin product edits, seller stock deductions, uploaded images, and the sample-data action update that in-memory catalog; they reset to the source-defined values when the server restarts. MongoDB is still used for authentication, staff, sales, invites, and alert acknowledgments, but not for product records or stock. The database's existing `medicines` collection is ignored by the app. To permanently clear its records from the configured database, run `npm run purge-products -- --confirm` after verifying `MONGODB_URI` and `MONGODB_DB_NAME`; this removes every document in that collection.

Product records support a separate brand field and optional uploaded product images (JPEG, PNG, or WebP; maximum 700 KB). Images are held with the in-memory product record, so they also reset when the server restarts. The API applies staff/admin permissions before reading or changing the catalog. Sales are stored in MongoDB, while their stock deductions only affect the in-memory catalog; restart the server to restore the values defined in code. No Firestore data or Firebase accounts are imported. Existing users must create accounts again; use the app's sample-data action if you want demo sales and inventory.

## Build and checks

- `npm run build` creates the production frontend bundle.
- `npm run lint` runs the TypeScript check.
- `npm test` runs the API authentication tests.
