-- GitHub 저장소 연동 정보 테이블
-- Supabase SQL Editor에서 실행하세요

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

-- 인덱스 (성능 최적화)
CREATE INDEX IF NOT EXISTS github_repositories_user_id_idx ON public.github_repositories(user_id);
CREATE INDEX IF NOT EXISTS github_repositories_repo_id_idx ON public.github_repositories(repo_id);
CREATE UNIQUE INDEX IF NOT EXISTS github_repositories_user_repo_unique ON public.github_repositories(user_id, repo_id);

-- RLS (Row Level Security) 활성화
ALTER TABLE public.github_repositories ENABLE ROW LEVEL SECURITY;

-- 정책: 사용자는 자신의 저장소만 조회 가능
CREATE POLICY "Users can view own repositories" ON public.github_repositories
    FOR SELECT USING (auth.uid() = user_id);

-- 정책: 사용자는 자신의 저장소만 추가 가능
CREATE POLICY "Users can insert own repositories" ON public.github_repositories
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 정책: 사용자는 자신의 저장소만 수정 가능
CREATE POLICY "Users can update own repositories" ON public.github_repositories
    FOR UPDATE USING (auth.uid() = user_id);

-- 정책: 사용자는 자신의 저장소만 삭제 가능
CREATE POLICY "Users can delete own repositories" ON public.github_repositories
    FOR DELETE USING (auth.uid() = user_id);

-- 테이블 권한 설정
GRANT SELECT, INSERT, UPDATE, DELETE ON public.github_repositories TO authenticated;

-- Updated_at 자동 업데이트 트리거 함수
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Updated_at 트리거 생성
CREATE TRIGGER update_github_repositories_updated_at BEFORE UPDATE ON public.github_repositories
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
