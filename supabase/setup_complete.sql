-- Git Going 통합 데이터베이스 설정 스크립트
-- 이 스크립트를 Supabase SQL Editor에서 실행하면 모든 필요한 테이블이 생성됩니다.


-- 0. Users Table (User Profile Sync) - GitHub Login Fix
CREATE TABLE IF NOT EXISTS public.users (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email TEXT,
    full_name TEXT,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.users;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;

CREATE POLICY "Public profiles are viewable by everyone" ON public.users FOR SELECT USING (true);
CREATE POLICY "Users can insert their own profile" ON public.users FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE USING (auth.uid() = id);

-- Function to handle new user signup (including GitHub OAuth)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, email, full_name, avatar_url)
    VALUES (
        new.id,
        new.email,
        new.raw_user_meta_data->>'full_name',
        new.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO UPDATE
    SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        avatar_url = EXCLUDED.avatar_url;
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- 1. Reviews Table (이용후기)
CREATE TABLE IF NOT EXISTS public.reviews (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL, -- Changed reference to public.users
    nickname TEXT NOT NULL,
    content TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS reviews_created_at_idx ON public.reviews(created_at DESC);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view reviews" ON public.reviews;
DROP POLICY IF EXISTS "Anyone can insert reviews" ON public.reviews;

CREATE POLICY "Anyone can view reviews" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Anyone can insert reviews" ON public.reviews FOR INSERT WITH CHECK (true);

GRANT SELECT, INSERT ON public.reviews TO anon;
GRANT SELECT, INSERT ON public.reviews TO authenticated;


-- 2. GitHub Repositories Table (저장소 연동 정보)
CREATE TABLE IF NOT EXISTS public.github_repositories (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    repo_id BIGINT NOT NULL,
    repo_name TEXT NOT NULL,
    repo_full_name TEXT NOT NULL,
    owner TEXT NOT NULL,
    private BOOLEAN DEFAULT false,
    description TEXT,
    default_branch TEXT DEFAULT 'main',
    is_active BOOLEAN DEFAULT true,
    connected_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    last_analyzed_at TIMESTAMP WITH TIME ZONE,
    webhook_configured BOOLEAN DEFAULT false,
    webhook_id BIGINT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS github_repositories_user_id_idx ON public.github_repositories(user_id);
CREATE INDEX IF NOT EXISTS github_repositories_repo_id_idx ON public.github_repositories(repo_id);
CREATE UNIQUE INDEX IF NOT EXISTS github_repositories_user_repo_unique ON public.github_repositories(user_id, repo_id);

ALTER TABLE public.github_repositories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own repositories" ON public.github_repositories;
DROP POLICY IF EXISTS "Users can insert own repositories" ON public.github_repositories;
DROP POLICY IF EXISTS "Users can update own repositories" ON public.github_repositories;
DROP POLICY IF EXISTS "Users can delete own repositories" ON public.github_repositories;

CREATE POLICY "Users can view own repositories" ON public.github_repositories FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own repositories" ON public.github_repositories FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own repositories" ON public.github_repositories FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own repositories" ON public.github_repositories FOR DELETE USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.github_repositories TO authenticated;

-- Updated_at Trigger Function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_github_repositories_updated_at ON public.github_repositories;
CREATE TRIGGER update_github_repositories_updated_at BEFORE UPDATE ON public.github_repositories
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();


-- 3. Conflict Detections Table (충돌 감지 결과)
CREATE TABLE IF NOT EXISTS public.conflict_detections (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repository_id UUID REFERENCES public.github_repositories(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    branch_from TEXT NOT NULL,
    branch_to TEXT NOT NULL,
    conflict_type TEXT NOT NULL CHECK (conflict_type IN ('merge', 'logical', 'schema', 'dependency', 'style')),
    severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
    file_path TEXT,
    line_number INTEGER,
    details JSONB DEFAULT '{}'::jsonb,
    ai_suggestion TEXT,
    fixed_code TEXT,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'ignored')),
    resolved_at TIMESTAMP WITH TIME ZONE,
    detected_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS conflict_detections_repository_id_idx ON public.conflict_detections(repository_id);
CREATE INDEX IF NOT EXISTS conflict_detections_user_id_idx ON public.conflict_detections(user_id);
CREATE INDEX IF NOT EXISTS conflict_detections_severity_idx ON public.conflict_detections(severity);
CREATE INDEX IF NOT EXISTS conflict_detections_status_idx ON public.conflict_detections(status);
CREATE INDEX IF NOT EXISTS conflict_detections_detected_at_idx ON public.conflict_detections(detected_at DESC);

ALTER TABLE public.conflict_detections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own conflict detections" ON public.conflict_detections;
DROP POLICY IF EXISTS "Users can insert own conflict detections" ON public.conflict_detections;
DROP POLICY IF EXISTS "Users can update own conflict detections" ON public.conflict_detections;
DROP POLICY IF EXISTS "Users can delete own conflict detections" ON public.conflict_detections;

CREATE POLICY "Users can view own conflict detections" ON public.conflict_detections FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own conflict detections" ON public.conflict_detections FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own conflict detections" ON public.conflict_detections FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own conflict detections" ON public.conflict_detections FOR DELETE USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conflict_detections TO authenticated;


-- 4. GitHub Webhooks Table (웹훅 로그)
CREATE TABLE IF NOT EXISTS public.github_webhooks (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repository_id UUID REFERENCES public.github_repositories(id) ON DELETE SET NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    event_action TEXT,
    delivery_id TEXT,
    ref TEXT,
    before_sha TEXT,
    after_sha TEXT,
    pusher_name TEXT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processed BOOLEAN DEFAULT false,
    processed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    received_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS github_webhooks_repository_id_idx ON public.github_webhooks(repository_id);
CREATE INDEX IF NOT EXISTS github_webhooks_event_type_idx ON public.github_webhooks(event_type);
CREATE INDEX IF NOT EXISTS github_webhooks_processed_idx ON public.github_webhooks(processed);
CREATE INDEX IF NOT EXISTS github_webhooks_received_at_idx ON public.github_webhooks(received_at DESC);

ALTER TABLE public.github_webhooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own webhooks" ON public.github_webhooks;
DROP POLICY IF EXISTS "Service can insert webhooks" ON public.github_webhooks;
DROP POLICY IF EXISTS "Users can update own webhooks" ON public.github_webhooks;

CREATE POLICY "Users can view own webhooks" ON public.github_webhooks FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Service can insert webhooks" ON public.github_webhooks FOR INSERT WITH CHECK (true); -- anon 권한 필요
CREATE POLICY "Users can update own webhooks" ON public.github_webhooks FOR UPDATE USING (auth.uid() = user_id);

GRANT SELECT, UPDATE ON public.github_webhooks TO authenticated;
GRANT INSERT ON public.github_webhooks TO anon;


-- 5. Notifications Table (알림 및 중요 변경사항 로그)
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('info', 'warning', 'error', 'success')),
    message TEXT NOT NULL,
    data JSONB DEFAULT '{}'::jsonb,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS notifications_created_at_idx ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_is_read_idx ON public.notifications(is_read);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can insert own notifications" ON public.notifications;

CREATE POLICY "Users can view own notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own notifications" ON public.notifications FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own notifications" ON public.notifications FOR INSERT WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
