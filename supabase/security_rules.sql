-- Security Scanning Rules Protocol
-- This script creates a table for security scanning rules and seeds it with initial patterns to detect exposed API keys.

-- Ensure uuid-ossp extension is enabled for uuid_generate_v4()
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Security Rules Table
CREATE TABLE IF NOT EXISTS public.security_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_name TEXT NOT NULL,
    pattern_regex TEXT NOT NULL, -- Examples: '(?i)(sk-[a-zA-Z0-9]{20,})'
    risk_score INTEGER DEFAULT 100,
    warning_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.security_rules ENABLE ROW LEVEL SECURITY;

-- Policies
-- Allow authenticated users (and service role) to view rules
CREATE POLICY "Authenticated users can view security rules" 
    ON public.security_rules 
    FOR SELECT 
    TO authenticated 
    USING (true);

-- 2. Initial Data Injection (Prevention of high-cost accidents)
INSERT INTO public.security_rules (rule_name, pattern_regex, warning_message)
VALUES
    ('GOOGLE_API_KEY_SCAN', 'AIza[0-9A-Za-z-_]{35}', '구글 API 키 노출 감지! 8천만 원 청구의 주범이 될 수 있습니다.'),
    ('OPENAI_KEY_SCAN', 'sk-[a-zA-Z0-9]{48}', 'OpenAI API 키가 코드에 노출되었습니다. 즉시 .env로 옮기세요.');
