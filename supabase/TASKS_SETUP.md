# Tasking system: server-side setup (once)

The app side is live. These three steps need your Supabase (and optionally OneDrive/mail) accounts.

1. **Scheduled reminders + email fallback**
   - Supabase → Edge Functions → new function `hub-tasks-cron`, paste `supabase/functions/hub-tasks-cron/index.ts`, Verify JWT **off**.
   - Secrets: `CRON_SECRET` (long random text). For email: `RESEND_API_KEY` (resend.com, domain scenedrome.com verified) and optionally `MAIL_FROM`.
   - SQL Editor: run `supabase/update-2026-12-tasks-cron.sql` after putting the same secret in it.
   - Check: Edge Functions → hub-tasks-cron → Logs shows a run every 15 minutes.
2. **Phone push for Urgent tasks** already works: every notification row triggers `hub-push` (see `update-2026-11-push.sql`).
3. **OneDrive upload and delete at final approval** needs a Microsoft Entra app (Files.ReadWrite) — not set up. Until then the task form stores a OneDrive link, and nothing is deleted automatically.
