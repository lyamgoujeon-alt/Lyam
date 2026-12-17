# LifeTrader Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}` and all subcollections (`/programs`, `/workouts`, `/habits`, `/dailyLogs`, `/meals`, `/goals`, `/tasks`) belongs exclusively to `userId == request.auth.uid`. Cross-user reads, writes, or collection-wide `list` queries are strictly denied.
2. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Timestamps**: `uid` / `userId` and `createdAt` cannot be modified after creation. Both `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
4. **Master Gate**: Subcollection creates require the parent `/users/{userId}` document to exist via `exists()`.
5. **Bounded Arrays & Strings**: Every string field enforces strict `.size()` bounds; every array enforces `.size() <= MAX` bounds to prevent Denial of Wallet attacks.
6. **Strict Field Allowlisting**: Both `create` (`hasAll` + `hasOnly`) and `update` (`affectedKeys().hasOnly(...)`) prevent shadow/ghost fields.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/users/alice/workouts/w1` -> DENIED.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` creating `/users/alice/habits/h1` -> DENIED.
3. **Cross-User Read**: Bob (`uid: bob`) reading `/users/alice` or `/users/alice/meals/m1` -> DENIED.
4. **Cross-User List Scraping**: Bob listing `/users` or `/users/alice/tasks` -> DENIED.
5. **Identity Spoofing on Create**: Bob creating `/users/bob/habits/h1` with `userId: "alice"` -> DENIED.
6. **Shadow Ghost Field Injection**: Alice creating `/users/alice/goals/g1` with extra field `isAdmin: true` -> DENIED (`hasOnly` rejects).
7. **Timestamp Forgery on Create**: Alice creating `/users/alice/tasks/t1` with client-supplied `createdAt` != `request.time` -> DENIED.
8. **Immutable Field Tampering on Update**: Alice updating `/users/alice/goals/g1` trying to alter `createdAt` or `userId` -> DENIED.
9. **Resource Poisoning via Long ID**: Alice creating `/users/alice/habits/` + 500-char ID -> DENIED (`isValidId` rejects > 128 chars).
10. **Value Poisoning on Update**: Alice updating `/users/alice/dailyLogs/2026-11-14` with `waterMl: -500` or `waterMl: "lots"` -> DENIED (`isValidDailyLog` rejects).
11. **Unbounded Array Injection**: Alice writing `completedHabitIds` with 200 items (> 50 max) -> DENIED.
12. **Orphaned Subcollection Write**: Alice creating `/users/alice/workouts/w1` before `/users/alice` exists -> DENIED (`exists` parent gate rejects).
