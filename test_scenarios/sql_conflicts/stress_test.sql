
-- Stress Test for Git Going Architect DB Integrity
-- Purpose: Trigger shadow conflicts, reference errors, and verify parsing accuracy

-- 1. Table with complex types
CREATE TABLE IF NOT EXISTS stress_test_complex (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    title varchar(255) NOT NULL,
    metadata jsonb,
    created_at timestamptz DEFAULT now(),
    is_active bool DEFAULT true,
    price numeric(10,2)
);

-- 2. Shadow Conflict: Define table already existing in another file (e.g. migration)
-- (Assuming 'profiles' or 'repositories' exists in the workspace)
CREATE TABLE github_repositories (
    id uuid PRIMARY KEY,
    name text
);

-- 3. Reference error (Non-existent table)
CREATE TABLE stress_reference (
    id serial PRIMARY KEY,
    user_id uuid REFERENCES non_existent_table(id)
);

-- 4. Multi-line definition test
CREATE TABLE multi_line_test (
    id int,
    name text
);

-- 5. Case sensitivity test
CREATE TABLE CaseSensitiveTable (
    Id int,
    Name text
);

-- 6. RLS Policies
ALTER TABLE stress_test_complex ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own stress data" ON stress_test_complex FOR SELECT USING (auth.uid() = id);
