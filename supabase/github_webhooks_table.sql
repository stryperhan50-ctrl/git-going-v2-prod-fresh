-- GitHub Webhook 이벤트 로그 테이블
-- Supabase SQL Editor에서 실행하세요

CREATE TABLE IF NOT EXISTS public.github_webhooks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repository_id UUID REFERENCES public.github_repositories(id) ON DELETE SET NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Webhook 정보
    event_type TEXT NOT NULL,
    event_action TEXT,
    delivery_id TEXT,
    
    -- Git 정보
    ref TEXT, -- 브랜치명 (예: refs/heads/main)
    before_sha TEXT, -- 이전 커밋 SHA
    after_sha TEXT, -- 새 커밋 SHA
    pusher_name TEXT,
    
    -- Payload (전체 데이터)
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    
    -- 처리 상태
    processed BOOLEAN DEFAULT false,
    processed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    
    -- 메타데이터
    received_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 인덱스 (쿼리 최적화)
CREATE INDEX IF NOT EXISTS github_webhooks_repository_id_idx ON public.github_webhooks(repository_id);
CREATE INDEX IF NOT EXISTS github_webhooks_event_type_idx ON public.github_webhooks(event_type);
CREATE INDEX IF NOT EXISTS github_webhooks_processed_idx ON public.github_webhooks(processed);
CREATE INDEX IF NOT EXISTS github_webhooks_received_at_idx ON public.github_webhooks(received_at DESC);

-- RLS (Row Level Security) 활성화
ALTER TABLE public.github_webhooks ENABLE ROW LEVEL SECURITY;

-- 정책: 사용자는 자신의 Webhook 로그만 조회 가능
CREATE POLICY "Users can view own webhooks" ON public.github_webhooks
    FOR SELECT USING (auth.uid() = user_id);

-- 정책: Webhook은 서버에서만 추가 (anon 권한으로 추가)
CREATE POLICY "Service can insert webhooks" ON public.github_webhooks
    FOR INSERT WITH CHECK (true);

-- 정책: 사용자는 자신의 Webhook만 수정 가능
CREATE POLICY "Users can update own webhooks" ON public.github_webhooks
    FOR UPDATE USING (auth.uid() = user_id);

-- 테이블 권한 설정
GRANT SELECT, UPDATE ON public.github_webhooks TO authenticated;
GRANT INSERT ON public.github_webhooks TO anon; -- Webhook 수신용
