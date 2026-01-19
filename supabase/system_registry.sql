-- ==============================================================================
-- GitGoing System Registry
-- Purpose: Secure storage for Proprietary Protocols, Prompts, and Schemas.
-- Critical: This data must NOT be exposed in public Git repositories.
-- ==============================================================================

-- 1. Create the Registry Table
create table if not exists public.git_system_registry (
    id uuid default gen_random_uuid() primary key,
    name text not null unique,
    type text not null check (type in ('protocol', 'prompt', 'schema', 'config')),
    content jsonb not null,
    version text not null default '1.0.0',
    description text,
    is_active boolean default true,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

-- 2. Enable RLS (Row Level Security)
alter table public.git_system_registry enable row level security;

-- 3. Policy: Only Authenticated Users (Admins/System) can read
create policy "Allow read access for authenticated users"
on public.git_system_registry for select
to authenticated
using (true);

-- 4. Policy: Only Service Role or Admins can write (Strict)
-- Note: In a real scenario, restrict this to specific user UUIDs or roles.
create policy "Allow write access for service role only"
on public.git_system_registry for all
to service_role
using (true)
with check (true);

-- ==============================================================================
-- Initial Data Population: Sync-Integrity Protocol
-- ==============================================================================

insert into public.git_system_registry (name, type, content, version, description)
values (
    'GitGoing Sync-Integrity',
    'protocol',
    '{
        "goal": "Ensure identical data quantum across Web, VS Code, and Chrome Extension.",
        "requirements": {
            "parsing": "Isomorphic Regex/AST parsing in gitgoing-core",
            "normalization": "NFC Unicode Normalization + LF Line Endings",
            "hashing": "SHA-256 Atomic Hashing"
        },
        "modules": [
            "src/lib/isomorphic-core/index.ts",
            "src/lib/isomorphic-core/schema.ts",
            "src/lib/isomorphic-core/parser.ts"
        ]
    }'::jsonb,
    '1.0.0',
    'Protocol for ensuring data consistency across disparate execution environments.'
) on conflict (name) do update
set content = excluded.content, updated_at = now();

-- ==============================================================================
-- Initial Data Population: Antigravity Architect Prompt
-- ==============================================================================

insert into public.git_system_registry (name, type, content, version, description)
values (
    'Architect-Antigravity-Prompt',
    'prompt',
    '{
        "role": "system",
        "directives": [
            "Act as the Architect of the GitGoing system.",
            "Analyze code for merge conflicts, style violations, and logic errors.",
            "Output must strictly adhere to the SyncAnalysisResult schema.",
            "Do not halluncinate file paths; use relative paths from root."
        ],
        "output_format": "JSON",
        "constraints": {
            "max_tokens": 4096,
            "temperature": 0.2
        }
    }'::jsonb,
    '2.1.0',
    'Core prompt for the AI Architect engine used in VS Code and Web.'
) on conflict (name) do update
set content = excluded.content, updated_at = now();

-- ==============================================================================
-- Initial Data Population: Sync Schema Definition
-- ==============================================================================

insert into public.git_system_registry (name, type, content, version, description)
values (
    'Sync-Integrity-Schema',
    'schema',
    '{
        "interfaces": {
            "SyncIssue": ["id", "type", "message", "line", "startColumn", "endColumn"],
            "SyncConflict": ["severity", "file", "line", "reason", "solution"],
            "SyncAnalysisResult": ["normalizedContent", "hash", "fixedCode", "conflicts", "issues"]
        }
    }'::jsonb,
    '1.0.0',
    'JSON Schema representation of the isomorphic core types.'
) on conflict (name) do update
set content = excluded.content, updated_at = now();
