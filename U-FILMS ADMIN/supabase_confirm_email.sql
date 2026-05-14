-- Run in Supabase → SQL Editor (uses postgres privileges on auth schema).
--
-- Use this when sign-up succeeds but you never receive a confirmation email, so
-- sign-in fails with "Email not confirmed".
--
-- Long-term options:
--   1) Authentication → Providers → Email → turn OFF "Confirm email" (typical for internal admin).
--   2) Project Settings → Auth → configure custom SMTP so confirmation emails actually send.

-- Confirm ONE user (replace the email):
update auth.users
set email_confirmed_at = coalesce(email_confirmed_at, now())
where lower(email) = lower('YOUR_EMAIL@EXAMPLE.COM');

-- Optional: list recent users and confirmation state
-- select id, email, email_confirmed_at, created_at from auth.users order by created_at desc limit 20;
