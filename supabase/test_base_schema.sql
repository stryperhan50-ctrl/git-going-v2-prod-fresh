-- [TEST FOUNDATION] Base Tables for Integrity Scenarios
-- Purpose: provide "Gold Standard" definitions so AI and Local Sensors can detect drift.
-- Use this to support Conflict tests: conflict_schema_drift.sql, conflict_rls_security.sql, etc.

-- 1. Standard Profiles (The 'Gold Standard' for drift tests)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID REFERENCES auth.users(id) PRIMARY KEY,
    full_name TEXT NOT NULL, -- Logical Note: We use 'full_name', NOT 'p_name'.
    email TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Test Documents (For RLS Collision Detection)
CREATE TABLE IF NOT EXISTS public.test_documents (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    author_id UUID REFERENCES auth.users(id),
    title TEXT,
    content TEXT,
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Team Architecture (For Recursive RLS Conflict Detection)
CREATE TABLE IF NOT EXISTS public.test_teams (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    org_id UUID
);

CREATE TABLE IF NOT EXISTS public.test_user_teams (
    user_id UUID REFERENCES auth.users(id),
    team_id UUID REFERENCES public.test_teams(id),
    role TEXT DEFAULT 'member',
    PRIMARY KEY (user_id, team_id)
);

-- 4. Global Settings (For Type Drift tests)
CREATE TABLE IF NOT EXISTS public.global_settings (
    key TEXT PRIMARY KEY,
    is_enabled BOOLEAN DEFAULT true -- Logical Note: This should be BOOLEAN.
);
