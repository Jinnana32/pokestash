-- DEPRECATED for shared Supabase projects.
-- This original unprefixed migration collides with existing tables (e.g. profiles).
-- Use 20260314000001_pokestash_prefixed.sql instead.
--
-- Intentionally empty so `npm run db:migrate` skips harmful DDL.
select 1;
