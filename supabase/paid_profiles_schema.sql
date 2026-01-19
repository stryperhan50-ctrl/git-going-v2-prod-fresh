-- [ADVANCED] Paid Profiles & Subscription Architecture
-- This schema handles monetization, usage limits, and setting synchronization.

-- 1. 유료 고객 프로필 테이블
CREATE TABLE IF NOT EXISTS paid_profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  username TEXT,
  subscription_tier TEXT DEFAULT 'free', -- 'free', 'pro', 'small_team', 'enterprise'
  lemonsqueezy_customer_id TEXT, 
  architect_usage_count INTEGER DEFAULT 0,  
  settings_sync JSONB DEFAULT '{}',        
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- 2. 보안 정책 (RLS)
ALTER TABLE paid_profiles ENABLE ROW LEVEL SECURITY;

-- 상세 RLS 정책
DROP POLICY IF EXISTS "사용자는 자신의 프로필만 볼 수 있음" ON paid_profiles;
CREATE POLICY "사용자는 자신의 프로필만 볼 수 있음" 
ON paid_profiles FOR SELECT 
USING (auth.uid() = id);

DROP POLICY IF EXISTS "사용자는 자신의 프로필만 수정 가능" ON paid_profiles;
CREATE POLICY "사용자는 자신의 프로필만 수정 가능" 
ON paid_profiles FOR UPDATE 
USING (auth.uid() = id);

-- 3. [ADD] 자동 프로필 생성 트리거 (회원가입 시 자동 실행)
CREATE OR REPLACE FUNCTION handle_new_user_profile()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.paid_profiles (id, username)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'username');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user_profile();

-- 4. 결제 완료 시 사용 횟수 초기화 및 등급 상향 함수
CREATE OR REPLACE FUNCTION handle_new_subscription()
RETURNS trigger AS $$
BEGIN
  UPDATE public.paid_profiles 
  SET subscription_tier = 'pro', architect_usage_count = 0
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. [ADD] 외래 키 제약 조건 추가
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name = 'paid_profiles_subscription_tier_fkey'
  ) THEN
    ALTER TABLE public.paid_profiles 
    ADD CONSTRAINT paid_profiles_subscription_tier_fkey 
    FOREIGN KEY (subscription_tier) REFERENCES subscription_tiers(tier_id);
  END IF;
END $$;

-- 5. [ADD] 아키텍트 사용 횟수 증가 함수 (API에서 호출)
CREATE OR REPLACE FUNCTION increment_architect_usage(user_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE paid_profiles
  SET architect_usage_count = architect_usage_count + 1
  WHERE id = user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. [ADD] 실시간 상태 동기화 활성화 (Realtime Enablement)
-- conflict_detections 테이블의 실시간 변경 사항을 구독 가능하도록 설정
ALTER TABLE public.conflict_detections REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'conflict_detections'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.conflict_detections;
  END IF;
END $$;

-- 7. [ADD] 스키마 정합성 보정 (Schema Alignment)
-- VS Code 익스텐션이 기대하는 컬럼들이 없을 경우 추가
ALTER TABLE public.conflict_detections 
ADD COLUMN IF NOT EXISTS conflict_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS detected_issues JSONB DEFAULT '[]'::jsonb;
-- 8. [NEW] 워크스페이스 동기화 테이블 (Local File Bridge)
CREATE TABLE IF NOT EXISTS workspace_sync (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  repository_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users ON DELETE CASCADE,
  file_tree JSONB DEFAULT '[]'::jsonb, -- 프로젝트 디렉토리 구조
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- RLS 정책 설정
ALTER TABLE workspace_sync ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "사용자는 자신의 워크스페이스 트리만 볼 수 있음" ON workspace_sync;
CREATE POLICY "사용자는 자신의 워크스페이스 트리만 볼 수 있음" 
ON workspace_sync FOR SELECT 
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "사용자는 자신의 워크스페이스 트리만 수정 가능" ON workspace_sync;
CREATE POLICY "사용자는 자신의 워크스페이스 트리만 수정 가능" 
ON workspace_sync FOR ALL -- INSERT, UPDATE, DELETE 포함
USING (auth.uid() = user_id);

-- 실시간성 활성화
ALTER TABLE public.workspace_sync REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'workspace_sync'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_sync;
  END IF;
END $$;
