# Recipient calendar-owner blocks

Apply `recipient-blocks.sql` after `schema.sql`, `security-advisor-fix.sql`,
`family-coordination.sql`, `mobile-shared-calendar.sql`, `account-deletion.sql`
and `calendar-isolation.sql`. This is a separately reviewed deployment; adding
these files does not change production.

The authenticated RPCs take `calendar_owner_id` and the caller's captured
`expected_actor_id`. The expected ID is an equality guard against an account
switch while the client obtains its access token; the recipient is always
derived from `auth.uid()`. A missing or mismatched expected ID is rejected.

- `block_calendar_owner(uuid, uuid)` returns `{ "ownerId": "…", "blocked": true }`.
  The current recipient must have an invitation from that owner or an existing
  block. It declines their incoming memberships from that owner while preserving
  existing owner bans, and invalidates all old invitation tokens. Repeated calls
  are safe.
- `unblock_calendar_owner(uuid, uuid)` returns `{ "ownerId": "…", "blocked": false }`.
  It removes only the caller's block; no invitation or access is restored.
- The recipient can select their own `calendar_recipient_blocks` rows to list
  `owner_id`, `owner_email` and `created_at`. Direct application writes and other
  users' reads are denied. Auth-account deletion cascades these records.

The migration drops the obsolete one-argument development RPCs, leaving no
unguarded application overload behind.

A block is separate from leaving one calendar. Leaving continues to use
`respond_calendar_invitation(id, 'declined')`. Neither a declined invitation nor
a block can be changed directly back to active. An owner must issue a fresh
pending invitation, and the recipient must accept it. Legacy active invitations
without a bound account can still be accepted by their matching recipient.
Pending invitation role/note edits preserve the sent link. A real reissue from
declined or banned to pending creates a fresh token, as do revocations.

Owner **Restore access** clients must send `pending`, not `active`; otherwise
the operation fails closed. Deploy the updated website with this migration.
Older native clients expose Remove access rather than Restore. They cannot
override a recipient's block, but do not offer its new controls.

The durable guards are triggers, not replacements of the isolation functions.
Replaying `calendar-isolation.sql` therefore does not remove block, token or
acceptance enforcement. For a full bootstrap/replay, apply this migration last;
it is safe to repeat. Do not disable the guards to accommodate an older client.

Membership mutations and block/unblock operations take one transaction-scoped
advisory lock before membership row locks. This serializes invitation/access
changes, including direct table writes; owner schedule reads and event edits do
not acquire that lock. The checked shared-calendar function's existing member
row locks ensure an in-flight member operation finishes before block revocation
commits. New reads, writes, comments and pickup coordination then fail their
existing active-membership checks. Owner data and other recipients are preserved.

This implements incoming calendar-owner blocking. It does not claim content
filtering, a general block of every author in another owner's calendar, or an
automatic abuse-report moderation service.

## Local acceptance, November 29, 2026

The website adds distinct **Leave calendar** and **Block sender** actions to the
recipient mailbox, plus a recipient-only **Blocked senders** list with Unblock.
Leave ends one membership; Block ends incoming access from that owner across
calendars. Unblock allows a new invitation and never restores the old access.
English and Chinese copy describes these different scopes before confirmation.

The six acceptance scenarios are covered locally:

1. Leave one accepted calendar while another remains available. A canceled
   confirmation does nothing, and an older membership read cannot restore the
   departed card.
2. Block an owner with active and pending calendars. Existing owner bans remain
   banned; affected tokens, checked calendar reads/edits, comments and pickup
   coordination are denied. Reinvite, new-calendar, direct-write, Restore and
   delete/recreate attempts do not bypass the block.
3. Unblock only as the same authenticated recipient. Other accounts, missing or
   stale captured actor IDs, and stale profile email fail. A new pending
   invitation and recipient acceptance are required to rejoin.
4. Owner Ban followed by **Invite again** creates a fresh pending invitation.
   The web reloads its authoritative token and Copy uses that new token. If the
   read fails, stale Copy is disabled and an already generated link is cleared.
   Declined or banned memberships never offer Copy.
5. A role or note edit to the same pending invitation preserves its sent token.
   A genuine new invitation or revocation rotates it.
6. The owner's full schedule and legitimate role/Ban/Remove controls remain
   usable, other families remain unaffected, and auth-account deletion cascades
   the private block records.

Final local evidence: **1,022/1,022 application tests**, including **14 new web
cases**, and **47/47 isolated PostgreSQL checks**, including **19 recipient-block
cases**. There were no skips or failures. Commands (dependencies installed):

```sh
node --test --test-concurrency=4 tests/*.test.cjs
KIDSSYNC_PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite node --test tests/recipient-blocks-postgres.cjs tests/calendar-isolation-postgres.cjs tests/calendar-member-ban-postgres.cjs tests/account-deletion-postgres.cjs tests/mobile-shared-rpc-postgres.cjs
```

A local browser fixture ran the production functions with fictional accounts
and fake RPCs: Leave cancel/confirm, two-calendar Block with another sender kept,
keyboard Unblock without restored cards, Chinese labels and denied Block with
unchanged access all passed. Controls retained 44-pixel minimum height. This
browser check does not establish live server or real-account acceptance.

Database checks use an isolated, single-backend PGlite runtime. The advisory-lock
order was reviewed; no multi-session stress test or production migration was
performed. The deployer must separately review/apply this migration after the
installed calendar-isolation rules and deploy the matching website. Build 5
receives server enforcement but has no native Leave/Block/Unblock controls; use
its companion website for these actions. Native controls require another build.
