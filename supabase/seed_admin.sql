-- Makes one existing user the admin. Run this once in the Supabase SQL editor
-- after creating your own user in Authentication > Users.
--
-- 1. Replace the email below with the email you signed up with.
-- 2. Click Run. You should see "<email> is now the admin."
--
-- The same command also recovers the admin role if the admin's account is
-- lost: it makes the chosen user the admin and turns the old admin into a member.

select public.force_admin('you@example.com');
