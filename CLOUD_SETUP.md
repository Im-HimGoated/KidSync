# KidsSync cloud accounts

KidsSync uses Supabase Auth and row-level-secured data for schedules, recipient-specific sharing links, invitation notes, and calendar comments. Guest mode continues to work without this setup, but cross-device accounts and sharing require it.

1. Create a Supabase project at https://supabase.com/dashboard.
2. For a new database, apply `supabase/schema.sql`, then `family-coordination.sql`, `mobile-shared-calendar.sql`, `account-deletion.sql` and finally `calendar-isolation.sql` from the same directory. Use `live-sync.sql` to enable owner schedule notifications.
3. Open **Project Settings > API** and copy the Project URL and publishable key.
4. Put those two public values in `shared/backend/config.js` (the web and React Native apps share this file):

   ```js
   // Edit the existing config object; retain its browser/CommonJS exports.
   const config = Object.freeze({
     url: "https://YOUR_PROJECT.supabase.co",
     publishableKey: "sb_publishable_YOUR_KEY"
   });
   ```

5. In **Authentication > URL Configuration**, set the Site URL to the deployed KidsSync URL. Add local and preview URLs as redirect URLs while testing.
6. Redeploy the site. Create an account in KidsSync, then sign in with the same email and password on another device.

The React Native app reuses this project's existing Auth users, tables, RLS,
and Realtime publication. Do not create a new project or rerun schema setup just
to add mobile. See `mobile/README.md` for native setup and remaining release work.

The sharing rules are enforced in the database:

- **Viewer** can open the shared calendar and, after signing in and accepting, read comments.
- **Commenter** can read the calendar and add comments, but cannot change events.
- **Editor** can add, edit, and delete events and can also comment.
- Anyone with an invitation link can immediately see a sanitized, read-only event preview. The preview excludes emails, comments, invitation notes, account settings, event notes, and unshared calendars.
- Commenting and editing remain bound to the invited email address, an accepted invitation, and the assigned account role.
- Only the owner can read the raw schedule row. Accepted members use the checked calendar RPC and receive activities and profiles from their authorized calendar. The bearer preview is a separate restricted-field projection.

The publishable key is designed for browser use. Never add a `service_role` or secret key to this repository. Access to `family_schedules` is protected by the row-level security policies in `supabase/schema.sql`.

## Security Advisor notes

If the live database predates the current schema, run `supabase/security-advisor-fix.sql` in the KidsSync SQL Editor, then rerun the Security Advisor. It replaces the two owner-managed member update functions with `SECURITY INVOKER` versions, restricts their column grants, and ensures the owner update policy exists. It does not delete calendar data.

### Upgrading an existing collaboration database

On a database already running the family coordination and account deletion migrations, reapply `supabase/mobile-shared-calendar.sql` to install the current checked function, then apply `supabase/calendar-isolation.sql`. Each file runs transactionally. The isolation migration closes shared raw reads for all clients as soon as it commits. Owner sync continues. Updated web and phone clients use `mutate_shared_calendar_activities_checked` for member reads and edits. Older clients that relied on direct shared reads or the retired whole-array writer may show an unavailable shared calendar or edit until upgraded.

`get_shared_calendar_preview` validates the supplied invitation token, membership status and document's calendar identity inside a function with a fixed search path. It returns only the preview fields. Authenticated participation also binds the session to the current Auth user and recipient email. The projection and checked sharing functions have separate execution grants. The migration preserves the existing account-deletion policies and realtime publication.

**Leaked Password Protection Disabled** cannot be resolved on a Free plan. Supabase makes that Auth setting available on Pro and above. Upgrading is a billing decision; do not replace this with a browser-only password check, which cannot enforce the policy for all sign-up and password-change routes.
