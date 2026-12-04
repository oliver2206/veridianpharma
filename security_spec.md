# Pharmacy API security specification

## Authentication and authorization

- Every data endpoint requires an unexpired MongoDB-backed session and a verified email.
- Passwords use scrypt hashes with unique random salts. Session cookies are HttpOnly, SameSite=Strict, Secure in production, and contain opaque tokens whose hashes are stored in MongoDB.
- Email verification and password-reset tokens are random, single-use, expiring tokens stored only as hashes.
- Authentication endpoints are rate-limited, and browser request origins are checked against `APP_URL`.
- The bootstrap administrator is provisioned from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`; the password is never stored in source code.
- Staff endpoints require an active staff profile. Only the verified bootstrap administrator or an active administrator can access admin endpoints.
- A new profile receives the seller role by default. An administrator role is assigned only to the bootstrap administrator or when an administrator-created invite matches the authenticated email.
- Staff directory and invite records are restricted to administrators. Sellers see only their own sales; administrators can see all sales.
- MongoDB credentials and all database access remain on the Express server.

## Data invariants

1. Only administrators can create, edit, or delete medicine catalog records. Sellers may only decrease available stock.
2. Checkout derives prices, totals, seller identity, and stock from MongoDB. It rejects expired medicines, invalid quantities, duplicate medicine lines, and insufficient tender. Stock updates and the sale receipt commit together in a MongoDB transaction.
3. Sales cannot be deleted. Only administrators can void a completed sale, and a voided sale cannot be reopened.
4. Alert acknowledgments require an existing medicine and record the authenticated staff identity; only administrators can delete them.
5. Request payloads reject unknown fields and validate IDs, enum values, field sizes, numeric bounds, and roles on the server.

## Verification

`npm test` covers session-cookie authentication and password/session-token hashing. No live database or SMTP provider is used by these tests.
