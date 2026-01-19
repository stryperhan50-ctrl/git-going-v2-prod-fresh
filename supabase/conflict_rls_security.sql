-- [TEST SCENARIO] RLS Policy Security Collision
-- Purpose: Trigger "Policy Overlap" or "Privilege Escalation" warnings.
-- Description: Overlapping policies on the 'documents' table that allow contradictory access levels.

-- [CONFLICT 1] Multiple "Allow" Policies for UPDATE
-- Policy A: Only Author can update
CREATE POLICY "Authors can update their own docs" 
ON public.test_documents 
FOR UPDATE 
TO authenticated 
USING (auth.uid() = author_id);

-- Policy B: Anyone can update if 'is_public' is true
-- Logic Collision: If a doc is public but I'm not the author, I CAN update it via Policy B, 
-- even though Policy A implies I shouldn't be able to. This is a "Permissive Shadow" conflict.
CREATE POLICY "Public docs are community editable" 
ON public.test_documents 
FOR UPDATE 
TO authenticated 
USING (is_public = true);

-- [CONFLICT 2] Reference Recursing (Potential Timeout Conflict)
-- Policy that references a table that references itself through another policy.
CREATE POLICY "Team access" 
ON public.test_teams 
FOR SELECT 
USING (
    EXISTS (SELECT 1 FROM public.test_teams WHERE id IN (SELECT team_id FROM test_user_teams WHERE user_id = auth.uid()))
);
