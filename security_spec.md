# Security Specification — Portal Kurikulum SMKN 1 Sidayu Gresik

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied for all reads and writes.
2. **Admin-Only Mutations**: Only verified Admin users (`rehucyuit@gmail.com` with `email_verified == true`, or UIDs registered in `/admins/{uid}` by the primary admin) can create, update, or delete `/portalConfig/main`, `/categories/{categoryId}`, or `/apps/{appId}`.
3. **Public Catalog Read (Zero PII)**: Unauthenticated school users (teachers/students) can `get` `/portalConfig/main` and `get`/`list` `/categories` and `/apps`, none of which contain PII (`email`, `phone`, `address`).
4. **PII Isolation**: `/admins/{adminUid}` stores admin email and can never be listed (`allow list: if false`) and can only be read by the matching verified user or the bootstrapped primary admin.
5. **Relational Integrity**: Every `/apps/{appId}` write verifies via `existsAfter()` that `categoryId` points to a real category document in `/categories/{categoryId}`.
6. **Strict Schema & Immutability**: Document IDs match `^[a-zA-Z0-9_\-]+$`, `id` and `createdAt` are immutable on update, all strings enforce strict `size()` bounds, and server timestamps equal `request.time`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Be Rejected with `PERMISSION_DENIED`)
1. **Unauthenticated App Create**: Non-signed-in user attempts to create `/apps/app-hack`.
2. **Unverified Email Admin Spoof**: Signed-in user with `email: "rehucyuit@gmail.com"` and `email_verified: false` attempts to write `/apps/app-hack`.
3. **Non-Admin Verified User Write**: Verified non-admin Google user attempts to create/update/delete `/apps/{appId}` or `/categories/{categoryId}`.
4. **Privilege Escalation (Self-Admin)**: Non-bootstrapped user attempts to create `/admins/{request.auth.uid}` with `role: "admin"`.
5. **Shadow / Ghost Field Injection**: Admin sends `{ ...validApp, isAdminOverride: true }` on `/apps/app-1` create or update.
6. **ID Poisoning / Oversized Doc ID**: Client attempts to access or create `/apps/` with a 200-character or invalid-character ID (`../evil`).
7. **Orphaned App Reference**: Admin attempts to create an app referencing non-existent `categoryId: "cat-does-not-exist"`.
8. **XSS / Invalid URL Scheme**: Admin attempts to create an app with `url: "javascript:alert(1)"` (fails `^https?://.*`).
9. **Denial-of-Wallet Oversized String**: Admin attempts to write a 10KB `name` or >350KB `thumbnail` string.
10. **Immutable Field Tampering**: Admin attempts to mutate `id` or `createdAt` on `/apps/{appId}` or `/categories/{categoryId}` update.
11. **Temporal Spoofing**: Client supplies a forged past/future `serverUpdatedAt` instead of `request.time`.
12. **Admin PII Scraping**: Non-bootstrapped user attempts `list` on `/admins` or `get` on another user's `/admins/{otherUid}`.
