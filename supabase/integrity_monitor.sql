-- Enable Realtime for this table
-- We use a safe block to add the table to the publication without breaking if other tables are missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime FOR TABLE integrity_reports;
  ELSE
    ALTER PUBLICATION supabase_realtime ADD TABLE integrity_reports;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN
    NULL; -- Table might already be in publication, ignore
  WHEN OTHERS THEN
    RAISE NOTICE 'Could not add table to publication: %', SQLERRM;
END
$$;

-- Table to store Local DB Integrity Reports from VS Code
CREATE TABLE IF NOT EXISTS public.integrity_reports (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    repo_name TEXT NOT NULL, -- e.g. "git-going-v2"
    status TEXT NOT NULL CHECK (status IN ('Healthy', 'Warnings', 'Critical')),
    tables_count INT DEFAULT 0,
    types_count INT DEFAULT 0,
    report_json JSONB, -- Detailed mismatch list
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT unique_user_repo UNIQUE (user_id, repo_name)
);

-- RLS Policies
ALTER TABLE public.integrity_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert their own reports" ON public.integrity_reports;
CREATE POLICY "Users can insert their own reports"
    ON public.integrity_reports FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own reports" ON public.integrity_reports;
CREATE POLICY "Users can update their own reports"
    ON public.integrity_reports FOR UPDATE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own reports" ON public.integrity_reports;
CREATE POLICY "Users can view their own reports"
    ON public.integrity_reports FOR SELECT
    USING (auth.uid() = user_id);

-- Function to update timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_integrity_reports_modtime ON public.integrity_reports;
CREATE TRIGGER update_integrity_reports_modtime
    BEFORE UPDATE ON public.integrity_reports
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
