# LEDGEr Closed Beta, Admin Invite Manager & Public Demo Security Specification

## 1. Data Invariants
1. **Live Closed Beta Allowlist**: Only verified Google accounts whose lowercase email is either the permanent admin (`davidscottshetley@gmail.com`) or has an active document at `/beta_invites/{email}` may read or write `/users/{userId}` or `/users/{userId}/catches/{catchId}`.
2. **Email Verification Mandate**: Every authenticated access check requires `request.auth.token.email_verified == true` to prevent email-spoofing attacks.
3. **Private PII & Catch Isolation**: Users can only read/write their own `/users/{userId}` document and `/users/{userId}/catches/{catchId}` subcollection; cross-user reads and writes are always denied.
4. **Live Beta Invite Protection (`/beta_invites/{inviteEmail}`)**: Only the verified admin may list, create, update, or delete invites. Signed-in verified users may `get` strictly their own `/beta_invites/{their_email}` document to verify membership, with zero cross-user PII exposure.
5. **Beta Request Queue Protection (`/beta_requests/{requestId}`)**: Prospective anglers may only `create` a strictly validated document with `status == 'pending'` and no admin review fields. Reading, listing, updating status, and deleting requests are strictly restricted to the verified admin.
6. **Public Read-Only Demo Snapshot**: `/public_demo_catches/{catchId}` is publicly readable (`get`, `list`) by unauthenticated visitors, strictly read-only for visitors and non-admin testers, and writable/deletable only by the verified admin.
7. **Storage Isolation (Option 1)**: `users/{userId}/catches/{fileName}` enforces verified owner isolation (`request.auth.uid == userId`) with `<= 2MB` image MIME validation so admin-approved testers work immediately without manual Storage rule edits; `demo-photos/{fileName}` remains strictly admin-writable.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Uninvited Sign-In Profile Creation**: Authenticated verified user `stranger@gmail.com` (not in `/beta_invites`) creates `/users/{uid}` -> DENIED.
2. **Unverified Admin Email Spoof**: Authenticated user with `email: "davidscottshetley@gmail.com"` and `email_verified: false` reads/writes `/beta_invites` or `/beta_requests` -> DENIED.
3. **Self-Invite Privilege Escalation**: Non-admin authenticated user creates `/beta_invites/stranger@gmail.com` -> DENIED (`isAdmin()` required).
4. **Cross-User Invite Scraping**: Authenticated tester attempts `list` on `/beta_invites` or `get` on `/beta_invites/other@gmail.com` -> DENIED.
5. **Beta Request PII Scraping**: Unauthenticated visitor or non-admin beta tester attempts `get` or `list` on `/beta_requests` -> DENIED (`isAdmin()` required).
6. **Pre-Approved Beta Request Spoof**: Visitor creates `/beta_requests/req_1` with `"status": "approved"` or `"reviewedBy": "davidscottshetley@gmail.com"` -> DENIED (`status == 'pending'` and no review keys on create).
7. **Shadow Field Injection on Beta Request**: Visitor creates `/beta_requests/req_2` with `"isAdmin": true` -> DENIED (`hasOnly` rejects ghost fields).
8. **Missing Vetting Info on Beta Request**: Visitor submits `/beta_requests/req_3` with `noFishingSocial: false` and empty `fishingSocial`, or `noFishingSocial: true` and empty `referralSource` -> DENIED.
9. **Resource Exhaustion / Array Poisoning on Beta Request**: Visitor submits `targetSpecies` with 50 elements or `notes` with 50KB string -> DENIED (`size()` bounds reject it).
10. **Non-Admin Status Tampering**: Non-admin user attempts `update` or `delete` on `/beta_requests/req_1` -> DENIED (`isAdmin()` required).
11. **Private UserId Leak in Public Demo**: Admin attempts to write `/public_demo_catches/c1` with `"userId": "private-uid"` or `blob:` URL -> DENIED.
12. **Path ID Poisoning & Cross-User Catch Hijack**: User creates `/users/{uidA}/catches/../../bad$id` or sets `userId: "uidB"` -> DENIED (`isValidId` and owner checks reject it).
