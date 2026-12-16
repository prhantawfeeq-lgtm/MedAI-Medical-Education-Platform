# MedAI Smart Memory Security Specification

## 1. Data Invariants
1. All Smart Memory profiles, learning history items, educational notifications, and flashcards belong exclusively to a verified authenticated user (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Subcollection documents under `/users/{userId}/...` require the parent `/users/{userId}` document to exist (`Master Gate`) and must match `data.uid == userId`.
3. `createdAt` and `uid` are immutable after document creation (`request.time` server timestamp required on create; `updatedAt == request.time` required on create and update).
4. List queries explicitly enforce `resource.data.uid == request.auth.uid` inside `allow list`.
5. No PII (`email`, `phone`, `address`) is stored in `/users/{userId}` profiles.

## 2. Adversarial "Dirty Dozen" Payloads Blocked by Rules
1. Unauthenticated read/write to `/users/{uid}/learningHistory/{id}` -> `PERMISSION_DENIED`.
2. Authenticated User B reading or listing User A's `/users/{uidA}/learningHistory` -> `PERMISSION_DENIED`.
3. Spoofed `uid` in create payload (`uid: "otherUser"`) -> `PERMISSION_DENIED`.
4. Unverified email token (`email_verified: false`) writing to `/users/{uid}` -> `PERMISSION_DENIED`.
5. Shadow field injection (`isAdmin: true` or `extraKey: 1`) on create or update -> `PERMISSION_DENIED` (`hasOnly` + `affectedKeys().hasOnly`).
6. Client-forged `createdAt` timestamp (`createdAt != request.time`) -> `PERMISSION_DENIED`.
7. Mutating `createdAt` or `uid` during update -> `PERMISSION_DENIED`.
8. Oversized string DoS (`fullExplanationArabic` > 8000 chars, `questionText` > 1000 chars, or `topicId` > 128 chars) -> `PERMISSION_DENIED`.
9. Invalid path ID containing forbidden characters (`topicId: "../admin"`) -> `PERMISSION_DENIED` (`isValidId`).
10. Invalid `sourceFeature` enum (`"diagnosis"`) or non-boolean `reviewEnabled` -> `PERMISSION_DENIED`.
11. Unbounded `preferredSubjects` array (> 15 items) -> `PERMISSION_DENIED`.
12. Out-of-bounds `quietHoursStart` (e.g. `29`) or negative `intervalDays` -> `PERMISSION_DENIED`.
