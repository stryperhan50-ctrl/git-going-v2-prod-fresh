-- [TEST SCENARIO] Schema Drift Conflict
-- This file simulates a database migration that conflicts with the existing 'users' table.

-- Conflict 1: Column Type Mismatch (Safe vs Destructive)
ALTER TABLE public.users 
ALTER COLUMN subscription_tier TYPE integer USING (subscription_tier::integer); 
-- Existing DB has 'text', this change breaks it.

-- Conflict 2: Dropping a column that is actively used
ALTER TABLE public.users DROP COLUMN last_login_ip;

-- Conflict 3: Creating a table that already exists
CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    message text
);
-- 'notifications' likely already exists in the base schema.
