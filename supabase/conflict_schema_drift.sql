-- [TEST SCENARIO] Schema Drift Conflict
-- Purpose: Trigger a "Missing Column" or "Type Mismatch" warning in GitGoing.
-- Description: This file defines a table 'user_profiles' but tries to use 'p_name' which was changed to 'full_name' in the core schema.

-- [CONFLICT 1] Column Naming Collision
CREATE TABLE IF NOT EXISTS public.test_audit_logs (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id uuid REFERENCES auth.users(id),
    -- EXPECTED: This logic assumes 'p_name' exists in Profiles, but our main schema uses 'full_name'
    profile_summary text DEFAULT 'Audit for ' || (SELECT p_name FROM profiles LIMIT 1),
    created_at timestamptz DEFAULT now()
);

-- [CONFLICT 2] Type Drift
-- In previous migrations, 'is_active' was boolean. Here it's being treated as an integer.
CREATE TABLE IF NOT EXISTS public.system_flags (
    id serial PRIMARY KEY,
    flag_key text UNIQUE,
    is_active integer DEFAULT 0 -- Logical conflict: Should be BOOLEAN to match standard profile status flags.
);
