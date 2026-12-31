-- MY WORD: the close opens the week's pieces to read, with no wait for the cron.
-- Run once in the Supabase SQL editor (myword-production), after the redesign
-- goes live. Safe with the old pages too: they still go by revealed_at.

begin;

-- Reading: a week's pieces open to its group once the week has closed.
-- (Before: once the cron had stamped revealed_at.) Your own always show.
alter policy "Members can read revealed submissions" on public.submissions
using (
  exists (
    select 1
    from public.group_members gm
    join public.weeks w on w.id = submissions.week_id
    where gm.group_id = submissions.group_id
      and gm.user_id = auth.uid()
      and ((w.closes_at <= now() and submissions.is_late_catchup = false)
           or submissions.user_id = auth.uid())
  )
);

-- Filing: only into an open week, in a group you belong to. Without this a
-- member could read everyone's pieces at the close, then file a late one.
-- Catch-up pieces go through the server, so this leaves them alone.
alter policy "Members can insert own submissions" on public.submissions
with check (
  auth.uid() = user_id
  and is_late_catchup = false
  and exists (
    select 1
    from public.group_members gm
    join public.weeks w on w.group_id = gm.group_id
    where gm.user_id = auth.uid()
      and gm.group_id = submissions.group_id
      and w.id = submissions.week_id
      and w.opens_at <= now() + interval '1 minute'
      and w.closes_at > now()
  )
);

commit;
