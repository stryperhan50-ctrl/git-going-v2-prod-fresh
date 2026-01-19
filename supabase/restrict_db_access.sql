-- [RESTRICTION] DB Integrity Feature - Paid Plan Only (v1.0.0 PRO)
-- Refactored to use 'subscription_tier' and include 'small_team'.

-- 1. [SYNC] Ensure paid_profiles uses unified column (subscription_tier)
-- Standard profile is already created in paid_profiles_schema.sql

-- 1.1 [NEW] Ensure integrity_reports exists
CREATE TABLE IF NOT EXISTS public.integrity_reports (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    repo_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Healthy', 'Warnings', 'Critical')),
    tables_count INT DEFAULT 0,
    types_count INT DEFAULT 0,
    report_json JSONB,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_user_repo UNIQUE (user_id, repo_name)
);

-- 2. Update RLS Policies for integrity_reports
-- READ Policy: Only Pro/Team/Enterprise users can view their reports
DROP POLICY IF EXISTS "Paid users can view their own reports" ON public.integrity_reports;
CREATE POLICY "Paid users can view their own reports"
ON public.integrity_reports FOR SELECT
USING (
  auth.uid() = user_id 
  AND (
    SELECT subscription_tier 
    FROM public.paid_profiles 
    WHERE id = auth.uid()
  ) IN ('pro', 'small_team', 'enterprise')
);

-- WRITE Policy: Only Pro/Team/Enterprise users can save/sync reports
DROP POLICY IF EXISTS "Paid users can sync their reports" ON public.integrity_reports;
CREATE POLICY "Paid users can sync their reports"
ON public.integrity_reports FOR ALL
USING (
  auth.uid() = user_id 
  AND (
    SELECT subscription_tier 
    FROM public.paid_profiles 
    WHERE id = auth.uid()
  ) IN ('pro', 'small_team', 'enterprise')
);

-- 3. [Helper] Function to check access (Using subscription_tiers features check)
CREATE OR REPLACE FUNCTION can_access_db_feature()
RETURNS boolean AS $$
DECLARE
  v_tier text;
  v_has_access boolean;
BEGIN
  SELECT subscription_tier INTO v_tier
  FROM public.paid_profiles
  WHERE id = auth.uid();
  
  SELECT (features->>'sql_conflict_detection')::boolean INTO v_has_access
  FROM public.subscription_tiers
  WHERE tier_id = v_tier;
  
  RETURN coalesce(v_has_access, false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. [TESTING helper] Function names updated for consistency
/*
CREATE OR REPLACE FUNCTION set_test_tier(new_tier text)
RETURNS void AS $$
BEGIN
  UPDATE public.paid_profiles
  SET subscription_tier = new_tier
  WHERE id = auth.uid();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
*/
