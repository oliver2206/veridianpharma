# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Admin-Only Catalog Creation & Deletion**: Only verified Admin staff (`barbiebarn77@gmail.com` or active `staff/{uid}.role == 'admin'`) can create, edit metadata/pricing/expiration, or delete documents in `/medicines/{medicineId}`. Sellers cannot create or delete medicines.
2. **Seller Stock-Decrement Only**: Verified active Sellers can ONLY update `quantity` and `updatedAt` on `/medicines/{medicineId}`, and `quantity` must strictly decrease (`0 <= incoming.quantity < existing.quantity`).
3. **Zero Self-Assigned Privilege Escalation**: A newly authenticated user creating `/staff/{uid}` cannot assign `role: 'admin'` unless verified against an Admin-created `/staffInvites/{inviteId}` document matching their verified email; otherwise `role` must strictly be `'seller'`.
4. **PII Isolation**: `/staff/{userId}` contains `email`; `get` is restricted to `request.auth.uid == userId || isAdmin()` and `list` is strictly restricted to `isAdmin()`.
5. **Immutable Sales Audit Trail**: `/sales/{saleId}` cannot be deleted by anyone. `createdAt` must equal `request.time`, `sellerUid` must equal `request.auth.uid`, `items` is bounded (`1 <= size <= 25`), and updates are restricted strictly to Admin voiding a `'completed'` sale to `'voided'` (terminal state locking).
6. **Relational Alert Integrity**: `/alertAcks/{ackId}` requires `exists(/databases/$(database)/documents/medicines/$(incoming().medicineId))` on create.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Promotion on Signup**: Seller sends `POST /staff/{uid}` with `{ role: 'admin', ... }` -> `PERMISSION_DENIED`.
2. **Seller Adds Medicine**: Seller sends `POST /medicines/{id}` with valid medicine schema -> `PERMISSION_DENIED`.
3. **Seller Edits Selling Price**: Seller sends `PATCH /medicines/{id}` changing `sellingPrice` and `updatedAt` -> `PERMISSION_DENIED`.
4. **Seller Increases Stock**: Seller sends `PATCH /medicines/{id}` with `quantity: existing.quantity + 50` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field on Medicine**: Admin sends `POST /medicines/{id}` with extra field `isBypassed: true` -> `PERMISSION_DENIED`.
6. **Unverified Email Spoofing**: Token with `email: 'barbiebarn77@gmail.com'` and `email_verified: false` attempts read/write -> `PERMISSION_DENIED`.
7. **PII Scraping**: Seller calls `list` on `/staff` or `get` on `/staff/{otherUid}` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Write to `/medicines/invalid$id!withSpaces` or 500-char doc ID -> `PERMISSION_DENIED`.
9. **Sale Attribution Spoofing**: Seller creates `/sales/{saleId}` with `sellerUid: 'another-uid'` -> `PERMISSION_DENIED`.
10. **Unbounded Sale Items Array**: Seller creates `/sales/{saleId}` with `items.size() == 30` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass on Voided Sale**: Admin attempts to revert `/sales/{saleId}` from `status: 'voided'` back to `status: 'completed'` -> `PERMISSION_DENIED`.
12. **Orphaned Alert Acknowledgment**: Staff creates `/alertAcks/{ackId}` referencing non-existent `medicineId: 'ghost_med_999'` -> `PERMISSION_DENIED`.
