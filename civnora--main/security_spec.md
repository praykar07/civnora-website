# SmartCity Connect — Security Specification

## Data Invariants
1. A citizen profile at `/users/{userId}` can only be created with `role == 'citizen'` and `civicPoints == 0` (except verified admins).
2. Private PII (email, phone, address, notification preferences) lives exclusively in `/users/{userId}/private/info`, accessible only to the owning user or verified Super Admin.
3. Only a verified Super Admin (`raykarmamta@gmail.com` with `email_verified == true` or existence in `/admins/{uid}`) can create/modify `/admins`, `/officers`, `/cities`, `/departments`, and `/settings`.
4. Citizens cannot change official issue status, department assignment, or severity directly; only officers (`/officers/{uid}`) or admins can perform official triage updates.
5. One active like per authenticated user per issue at `/issues/{issueId}/likes/{userId}`, atomically synchronized with `/issues/{issueId}.likeCount` (+1 / -1) using `existsAfter`/`getAfter`.
6. Internal authority notes at `/issues/{issueId}/notes/{noteId}` are strictly invisible to citizens.
7. Notifications at `/notifications/{notificationId}` are readable only by `resource.data.userId == request.auth.uid`.
8. All timestamps (`createdAt`, `updatedAt`, `timestamp`) must equal `request.time`.
9. Every string and list is strictly size-bounded and document IDs match `^[a-zA-Z0-9_\-]+$`.
10. Status history (`/issues/{issueId}/history`) and audit logs (`/auditLogs`) are append-only (no update/delete).

## Dirty Dozen Adversarial Payloads
1. **Self-promotion**: Citizen creates `/users/abc` with `{ role: "admin" }` → `PERMISSION_DENIED`.
2. **Role escalation on update**: Citizen updates `/users/abc` with `{ role: "officer" }` → `PERMISSION_DENIED`.
3. **Email spoofing**: Unverified token `{ email: "raykarmamta@gmail.com", email_verified: false }` writes `/settings/ranking` → `PERMISSION_DENIED`.
4. **Cross-user PII read**: User B reads `/users/userA/private/info` → `PERMISSION_DENIED`.
5. **Fake reporterId**: User A creates `/issues/i1` with `{ reporterId: "userB" }` → `PERMISSION_DENIED`.
6. **Unauthorized status change**: Citizen updates `/issues/i1` with `{ status: "Resolved" }` → `PERMISSION_DENIED`.
7. **Shadow field injection**: Citizen updates `/issues/i1` with `{ likeCount: 9999, isVerified: true }` → `PERMISSION_DENIED`.
8. **Orphan like without atomic counter**: User A creates `/issues/i1/likes/userA` without incrementing `/issues/i1.likeCount` → `PERMISSION_DENIED`.
9. **Internal note snooping**: Citizen reads or lists `/issues/i1/notes` → `PERMISSION_DENIED`.
10. **Notification scraping**: User A lists `/notifications` without scoping to `userId == request.auth.uid` → `PERMISSION_DENIED`.
11. **Backdated timestamp**: User A creates `/issues/i1` with `createdAt: "2020-01-01"` instead of `request.time` → `PERMISSION_DENIED`.
12. **ID poisoning**: User A creates `/issues/<200-char-invalid-id>` → `PERMISSION_DENIED`.
