-- MY WORD: stop the users table (email addresses included) being readable by anyone.
-- Run in the Supabase SQL editor (myword-production) AFTER the private-emails
-- branch goes live, or the leaderboard shows "Member #undefined" until it does.

begin;

-- This rule said "group members", but its condition was simply "true":
-- anyone holding the site's public key could read all rows, signed in or not.
drop policy "Group members can read co-member profiles" on public.users;

-- "Users can read own profile" stays, so everyone still sees their own details.
-- Signed-out visitors have no reason to read this table at all.
revoke select on public.users from anon;

commit;

-- UNDO:
-- grant select on public.users to anon;
-- create policy "Group members can read co-member profiles" on public.users for select using (true);
