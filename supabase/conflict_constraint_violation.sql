-- [TEST SCENARIO] Constraint Integrity Violation
-- Purpose: Trigger "Contradictory Logic" or "Circular Dependency" warnings.
-- Description: This script attempts to link 'projects' to 'tasks' in a way that might create a circular requirement.

-- [CONFLICT 1] Mandatory Parent-Child Paradox
CREATE TABLE IF NOT EXISTS public.projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    main_task_id uuid NOT NULL, -- Requires a task to exist first
    title text
);

CREATE TABLE IF NOT EXISTS public.tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id), -- Requires the project to exist first
    name text
);

-- Result: You cannot insert into either without disabling constraints. This is a logical "lock" conflict.

-- [CONFLICT 2] Range Contradiction
-- Subscriptions require 'amount' > 0, but this discount logic allows negative values.
CREATE TABLE IF NOT EXISTS public.test_discounts (
    id serial PRIMARY KEY,
    amount numeric CHECK (amount < 100), -- But doesn't specify lower bound.
    final_price numeric CHECK (final_price > 0)
);

-- Logic clash: A 105% discount logic would make final_price negative, violating the second check.
