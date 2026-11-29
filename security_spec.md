# CrewTrack Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only PII**: `/users/{userId}` holds user `email` and is readable/writable strictly by `request.auth.uid == userId`. No `list` access is granted on `/users`.
2. **Master Gate Membership**: Access to `/teams/{teamId}`, `/teams/{teamId}/opportunities/{opportunityId}`, `/teams/{teamId}/resources/{resourceId}`, `/teams/{teamId}/notes/{noteId}`, `/teams/{teamId}/logbook/{entryId}`, and `/teams/{teamId}/activities/{activityId}` requires the requester to exist in `/teams/{teamId}/members/{request.auth.uid}`.
3. **Invite-Gated Join**: A user cannot self-insert into `/teams/{teamId}/members/{uid}` as an `'admin'` unless they are atomically creating the parent `/teams/{teamId}` where `ownerId == request.auth.uid`. Otherwise, joining requires a valid `/invites/{code}` document pointing to `teamId`, and forces `role == 'member'`.
4. **Immutable Ownership, Audit Trail & Timestamps**: `createdAt`, `createdBy`, `addedByUid`, `authorUid`, `actorUid`, `ownerId`, and `teamId` cannot be mutated after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update. `/teams/{teamId}/activities/{activityId}` records are strictly append-only (`allow update: if false;`) covering opportunities, statuses, payments, resources, quick notes, and logbook entries, and only admins may delete them.
5. **Terminal State Protection**: Once an opportunity reaches `status == 'archived'`, non-admin members cannot mutate it (admins can restore or correct it).
6. **Strict Payload Boundaries & Safe Resource/Logbook URLs**: Every string, number, and array enforces explicit type and `.size()` bounds, plus `keys().hasAll` + `keys().hasOnly` on creates and `affectedKeys().hasOnly` on updates. `TeamResource.url` strictly requires `^https?://.+` (rejecting `javascript:` or arbitrary schemes), and resource edits/deletes are restricted to the creator or team admin (with teammates able to toggle `pinned`). `LogbookEntry` permits verified team admins and members to create, edit, and delete entries while bounding `features` (1–20), `attachments` (0–3, strictly `https?://` or compressed `data:image/(png|jpeg|webp);base64,` <= 200,000 chars), `dayNumber` (1–10,000), and `date` (`YYYY-MM-DD`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/teams/team-1/opportunities/opp-1`, `/teams/team-1/resources/res-1`, `/teams/team-1/logbook/log-1`, or `/teams/team-1/activities/act-1` with `auth == null`.
2. **Unverified Email Write**: Creating an opportunity, resource, logbook entry, or activity entry with `email_verified: false`.
3. **PII Cross-User Read**: User B calling `get(/users/user-a)`.
4. **Users Collection Scrape**: User A calling `list(/users)`.
5. **Invites Collection Scrape**: User A calling `list(/invites)`.
6. **Shadow Ghost Field Injection**: Creating an opportunity, resource, logbook entry, or activity with an extra unexpected key `{ ..., isVerified: true }`.
7. **Privilege Escalation on Join**: User B creating `/teams/team-1/members/user-b` with `role: 'admin'`.
8. **Forge Foreign Membership**: User A creating `/teams/team-1/members/user-b` (`uid != request.auth.uid`).
9. **Spoofed CreatedBy / AddedByUid / AuthorUid / ActorUid**: Creating an opportunity with `createdBy: 'other-user-id'`, a resource with `addedByUid: 'other-user-id'`, a logbook entry with `authorUid: 'other-user-id'`, or an activity log with `actorUid: 'other-user-id'`.
10. **Forged Server Timestamp**: Creating an opportunity, resource, logbook entry, or activity with `createdAt` set to a past client date instead of `request.time`.
11. **Oversized ID or Attachment Poisoning**: Creating an opportunity, resource, logbook entry, or activity with a 256-char or invalid-character ID (`opp$bad!`), or attaching a `javascript:` / oversized (>200KB) attachment payload on a logbook entry.
12. **Archived Opportunity Mutation, Unauthorized Resource Edit, & Audit Tampering**: A non-admin member attempting to edit an archived opportunity, rewrite another teammate's resource `url`, or update/tamper with an immutable `/activities` record.
