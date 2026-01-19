-- ==============================================================================
-- GitGoing Dynamic Configuration Injection
-- Purpose: Enable "Agent-Driven Auto-Updates" as requested.
-- Integration: Maps 'gitgoing_configs' requirements into the secure 'git_system_registry'.
-- ==============================================================================

-- 1. Groq API Settings (Dynamic Model Switching)
insert into public.git_system_registry (name, type, content, version, description)
values (
    'Global-Groq-Settings',
    'config',
    '{
        "model": "llama-3.3-70b-versatile",
        "temperature": 0.3,
        "max_tokens": 2048,
        "provider": "groq"
    }'::jsonb,
    '1.0.0',
    'Dynamic settings for the AI inference engine. Agents can update this.'
) on conflict (name) do update
set content = excluded.content, updated_at = now();

-- 2. System Instruction (The "Soul" of the Architect)
--    Note: This acts as the active instruction set, separate from the strict "Antigravity" prompt.
insert into public.git_system_registry (name, type, content, version, description)
values (
    'Architect-Active-Instruction',
    'prompt',
    '{
        "version": "2.4", 
        "role": "GitGoing Architect",
        "content": "당신은 깃고잉 아키텍트입니다. 코드 충돌을 방지하고 구조적 일관성을 유지하는 분석을 수행하십시오. 제이든 그리모어 v2.4를 준수하십시오. 모든 출력은 Sync-Integrity Schema를 따릅니다."
    }'::jsonb,
    '2.4.0',
    'Live system prompt that controls the personality and strictness of the analysis.'
) on conflict (name) do update
set content = excluded.content, updated_at = now();

-- 3. Supported Languages (Feature Toggles)
insert into public.git_system_registry (name, type, content, version, description)
values (
    'Supported-Languages',
    'config',
    '{
        "list": ["javascript", "typescript", "react", "html", "css", "python", "sql"], 
        "update_auto": true,
        "extensions": [".js", ".ts", ".jsx", ".tsx", ".html", ".css", ".py", ".sql"]
    }'::jsonb,
    '1.0.0',
    'List of languages eligible for auto-analysis. Updating this instantly enables new language support.'
) on conflict (name) do update
set content = excluded.content, updated_at = now();
