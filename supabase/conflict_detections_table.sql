-- 충돌 감지 결과 저장 테이블
-- Supabase SQL Editor에서 실행하세요

CREATE TABLE IF NOT EXISTS public.conflict_detections (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    repository_id UUID REFERENCES public.github_repositories(id) ON DELETE CASCADE NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    
    -- 브랜치 정보
    branch_from TEXT NOT NULL,
    branch_to TEXT NOT NULL,
    
    -- 충돌 정보
    conflict_type TEXT NOT NULL CHECK (conflict_type IN ('merge', 'logical', 'schema', 'dependency', 'style')),
    severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
    file_path TEXT,
    line_number INTEGER,
    
    -- 상세 정보 (JSON)
    details JSONB DEFAULT '{}'::jsonb,
    
    -- AI 분석 결과
    ai_suggestion TEXT,
    fixed_code TEXT,
    
    -- 메타데이터
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'ignored')),
    resolved_at TIMESTAMP WITH TIME ZONE,
    detected_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 인덱스 (쿼리 최적화)
CREATE INDEX IF NOT EXISTS conflict_detections_repository_id_idx ON public.conflict_detections(repository_id);
CREATE INDEX IF NOT EXISTS conflict_detections_user_id_idx ON public.conflict_detections(user_id);
CREATE INDEX IF NOT EXISTS conflict_detections_severity_idx ON public.conflict_detections(severity);
CREATE INDEX IF NOT EXISTS conflict_detections_status_idx ON public.conflict_detections(status);
CREATE INDEX IF NOT EXISTS conflict_detections_detected_at_idx ON public.conflict_detections(detected_at DESC);

-- RLS (Row Level Security) 활성화
ALTER TABLE public.conflict_detections ENABLE ROW LEVEL SECURITY;

-- 정책: 사용자는 자신의 충돌 감지 결과만 조회 가능
CREATE POLICY "Users can view own conflict detections" ON public.conflict_detections
    FOR SELECT USING (auth.uid() = user_id);

-- 정책: 사용자는 자신의 충돌 감지 결과만 추가 가능
CREATE POLICY "Users can insert own conflict detections" ON public.conflict_detections
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 정책: 사용자는 자신의 충돌 감지 결과만 수정 가능
CREATE POLICY "Users can update own conflict detections" ON public.conflict_detections
    FOR UPDATE USING (auth.uid() = user_id);

-- 정책: 사용자는 자신의 충돌 감지 결과만 삭제 가능
CREATE POLICY "Users can delete own conflict detections" ON public.conflict_detections
    FOR DELETE USING (auth.uid() = user_id);

-- 테이블 권한 설정
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conflict_detections TO authenticated;
