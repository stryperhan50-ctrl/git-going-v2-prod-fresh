-- Add pr_number to conflict_detections table
-- This allows us to query conflicts by PR number, enabling sharing of analysis results between VS Code and Chrome Extension.

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'conflict_detections' AND column_name = 'pr_number') THEN
        ALTER TABLE public.conflict_detections ADD COLUMN pr_number INTEGER;
    END IF;
END $$;

-- Create index for faster PR lookups
CREATE INDEX IF NOT EXISTS conflict_detections_pr_number_idx ON public.conflict_detections(pr_number);

-- Comment on column
COMMENT ON COLUMN public.conflict_detections.pr_number IS 'GitHub Pull Request Number (optional, for PR-specific analysis)';
