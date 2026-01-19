-- ============================================
-- GitGoing Tier-Based Language Access Control (Updated Pricing)
-- 요금제별 언어 지원 관리 시스템 - 실제 가격 반영
-- ============================================

BEGIN;

-- 1. 요금제 정의 테이블
create table if not exists subscription_tiers (
  tier_id text primary key,
  tier_name text not null,
  tier_display_name text not null,
  monthly_price numeric(10,2), -- null = contact sales / manual pricing
  max_fix_quota int, -- null = unlimited
  supported_languages text[] not null,
  max_team_size int, -- null = unlimited
  features jsonb default '{}'::jsonb,
  display_order int not null,
  created_at timestamptz default now()
);

-- 기존 테이블이 있을 경우 제약 조건 수동 제거 (CREATE TABLE IF NOT EXISTS는 기존 컬럼을 변경하지 않음)
alter table subscription_tiers alter column monthly_price drop not null;

-- 기존 데이터 삭제 후 재삽입 (CASCADE 추가하여 외래 키 관계 무시)
truncate table subscription_tiers cascade;

-- FREE Tier
insert into subscription_tiers (tier_id, tier_name, tier_display_name, monthly_price, max_fix_quota, supported_languages, max_team_size, features, display_order)
values (
  'free',
  'Free',
  '무료 플랜',
  0.00,
  5, -- 월 5회 Fix All 제한
  ARRAY['typescript', 'javascript'],
  1,
  jsonb_build_object(
    'analysis', 'unlimited',
    'fix_quota', '5/month',
    'db_integrity_check', false,
    'team_dashboard', false,
    'priority_support', false,
    'performance', '648 conflicts in 2-3s'
  ),
  1
);

-- PRO Tier ($19/월)
insert into subscription_tiers (tier_id, tier_name, tier_display_name, monthly_price, max_fix_quota, supported_languages, max_team_size, features, display_order)
values (
  'pro',
  'Pro',
  '프로 플랜',
  19.00,
  null, -- unlimited
  ARRAY['typescript', 'javascript', 'python', 'rust'],
  1,
  jsonb_build_object(
    'analysis', 'unlimited',
    'fix_quota', 'unlimited',
    'db_integrity_check', true,
    'team_dashboard', false,
    'priority_support', true,
    'advanced_detection', true,
    'performance', '648 conflicts in 2-3s',
    'security', 'local-only processing',
    'sql_conflict_detection', true
  ),
  2
);

-- SMALL TEAM Tier ($79/월, 최대 5인)
insert into subscription_tiers (tier_id, tier_name, tier_display_name, monthly_price, max_fix_quota, supported_languages, max_team_size, features, display_order)
values (
  'small_team',
  'Small Team',
  '스몰 팀 플랜',
  79.00,
  null, -- unlimited
  ARRAY['typescript', 'javascript', 'python', 'rust', 'unity'],
  5, -- 최대 5명으로 제한
  jsonb_build_object(
    'analysis', 'unlimited',
    'fix_quota', 'unlimited',
    'db_integrity_check', true,
    'team_dashboard', true,
    'priority_support', true,
    'advanced_detection', true,
    'unity_support', true,
    'centralized_rules', true,
    'performance', '648 conflicts in 2-3s',
    'security', 'local-only processing',
    'sql_conflict_detection', true
  ),
  3
);

-- ENTERPRISE Tier (가격 문의)
insert into subscription_tiers (tier_id, tier_name, tier_display_name, monthly_price, max_fix_quota, supported_languages, max_team_size, features, display_order)
values (
  'enterprise',
  'Enterprise',
  '엔터프라이즈 플랜',
  null, -- 가격 문의 (null로 표시)
  null,
  ARRAY['typescript', 'javascript', 'python', 'rust', 'unity', 'go', 'java', 'cpp'],
  null, -- unlimited team size
  jsonb_build_object(
    'analysis', 'unlimited',
    'fix_quota', 'unlimited',
    'db_integrity_check', true,
    'team_dashboard', true,
    'priority_support', true,
    'advanced_detection', true,
    'unity_support', true,
    'centralized_rules', true,
    'custom_rules', true,
    'dedicated_support', true,
    'sla_guarantee', '99.9%',
    'performance', '648 conflicts in 2-3s',
    'security', 'local-only processing',
    'sql_conflict_detection', true,
    'on_premise_option', true,
    'pricing_model', 'contact_sales'
  ),
  4
);

-- RLS 설정 (모든 사용자가 읽기 가능)
alter table subscription_tiers enable row level security;
drop policy if exists "Anyone can view tiers" on subscription_tiers;
create policy "Anyone can view tiers" on subscription_tiers for select using (true);

-- 2. 사용자 구독 정보 업데이트 (paid_profiles 테이블 확장)
alter table paid_profiles add column if not exists subscription_tier text default 'free' references subscription_tiers(tier_id);
alter table paid_profiles add column if not exists team_id uuid;
alter table paid_profiles add column if not exists team_role text; -- 'owner', 'member', 'viewer'

-- 3. 언어 지원 확인 함수
create or replace function check_language_support(p_language text)
returns boolean
language plpgsql
security definer
as $$
declare
  v_user_tier text;
  v_supported_languages text[];
begin
  -- 사용자의 현재 구독 등급 조회
  select subscription_tier into v_user_tier
  from paid_profiles
  where id = auth.uid();
  
  -- 구독 정보가 없으면 기본적으로 free tier
  if v_user_tier is null then
    v_user_tier := 'free';
  end if;
  
  -- 해당 tier에서 지원하는 언어 목록 조회
  select supported_languages into v_supported_languages
  from subscription_tiers
  where tier_id = v_user_tier;
  
  -- 요청한 언어가 지원 목록에 있는지 확인
  return p_language = any(v_supported_languages);
end;
$$;

-- 4. DB 체크 권한 확인 함수
create or replace function check_db_integrity_access()
returns boolean
language plpgsql
security definer
as $$
declare
  v_user_tier text;
  v_has_access boolean;
begin
  -- 사용자의 현재 구독 등급 조회
  select subscription_tier into v_user_tier
  from paid_profiles
  where id = auth.uid();
  
  if v_user_tier is null then
    v_user_tier := 'free';
  end if;
  
  -- DB 무결성 체크 기능 접근 여부 확인
  select (features->>'db_integrity_check')::boolean into v_has_access
  from subscription_tiers
  where tier_id = v_user_tier;
  
  return coalesce(v_has_access, false);
end;
$$;

-- 5. 사용자의 지원 언어 목록 조회
create or replace function get_supported_languages()
returns jsonb
language plpgsql
security definer
as $$
declare
  v_user_tier text;
  v_result jsonb;
begin
  -- 사용자의 현재 구독 등급 조회
  select subscription_tier into v_user_tier
  from paid_profiles
  where id = auth.uid();
  
  if v_user_tier is null then
    v_user_tier := 'free';
  end if;
  
  -- 해당 tier의 전체 정보 반환
  select jsonb_build_object(
    'tier_id', tier_id,
    'tier_name', tier_display_name,
    'monthly_price', monthly_price,
    'supported_languages', supported_languages,
    'features', features,
    'max_fix_quota', max_fix_quota
  ) into v_result
  from subscription_tiers
  where tier_id = v_user_tier;
  
  return v_result;
end;
$$;

-- 6. 업그레이드 필요 여부 확인
create or replace function check_upgrade_required(p_language text, p_action_type text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_is_supported boolean;
  v_user_tier text;
  v_recommended_tier text;
  v_recommended_price numeric;
  v_db_access boolean;
begin
  -- DB 체크 액션인 경우 별도 확인
  if p_action_type = 'db_integrity_check' then
    v_db_access := check_db_integrity_access();
    if not v_db_access then
      return jsonb_build_object(
        'upgrade_required', true,
        'feature', 'DB Integrity Check',
        'reason', 'DB 무결성 체크는 Pro 플랜부터 사용 가능합니다.',
        'recommended_tier', 'pro',
        'recommended_price', 19.00,
        'upgrade_url', 'https://gitgoing.com/pricing'
      );
    end if;
  end if;
  
  -- 언어 지원 여부 확인
  v_is_supported := check_language_support(p_language);
  
  if v_is_supported then
    return jsonb_build_object(
      'upgrade_required', false,
      'current_tier', (select subscription_tier from paid_profiles where id = auth.uid())
    );
  end if;
  
  -- 언어를 지원하는 최소 tier 찾기
  select tier_id, monthly_price into v_recommended_tier, v_recommended_price
  from subscription_tiers
  where p_language = any(supported_languages)
  order by monthly_price asc
  limit 1;
  
  return jsonb_build_object(
    'upgrade_required', true,
    'current_tier', (select subscription_tier from paid_profiles where id = auth.uid()),
    'language', p_language,
    'recommended_tier', v_recommended_tier,
    'recommended_price', v_recommended_price,
    'upgrade_url', 'https://gitgoing.com/pricing'
  );
end;
$$;

-- 7. 모든 요금제 정보 조회 (공개 API)
create or replace function get_all_tiers()
returns jsonb
language plpgsql
security definer
as $$
declare
  v_result jsonb;
begin
  select jsonb_agg(
    jsonb_build_object(
      'tier_id', tier_id,
      'tier_name', tier_name,
      'display_name', tier_display_name,
      'price', monthly_price,
      'languages', supported_languages,
      'max_team_size', max_team_size,
      'features', features
    ) order by display_order
  ) into v_result
  from subscription_tiers;
  
  return v_result;
end;
$$;

-- 8. 기존 check_quota 함수 업데이트 (언어 체크 추가)
create or replace function check_quota(p_action_type text, p_language text default 'typescript')
returns boolean
language plpgsql
security definer
as $$
declare
  v_count int;
  v_monthly_limit int;
  v_user_tier text;
begin
  -- 1. 언어 지원 여부 먼저 확인
  if not check_language_support(p_language) then
    raise exception 'Language % not supported in current plan. Upgrade to Pro ($19/mo) required.', p_language;
  end if;
  
  -- 2. 사용자 tier 조회
  select subscription_tier, st.max_fix_quota 
  into v_user_tier, v_monthly_limit
  from paid_profiles pp
  join subscription_tiers st on pp.subscription_tier = st.tier_id
  where pp.id = auth.uid();
  
  if v_user_tier is null then
    v_user_tier := 'free';
    v_monthly_limit := 5;
  end if;
  
  -- 3. 분석(analyze_code)은 모든 플랜에서 무제한
  if p_action_type = 'analyze_code' then
    return true;
  end if;
  
  -- 4. Fix 작업은 quota 확인
  if p_action_type = 'fix_issue' then
    -- unlimited quota (Pro 이상)
    if v_monthly_limit is null then
      return true;
    end if;
    
    -- Free tier는 월 5회 제한
    select count(*) into v_count
    from usage_logs
    where user_id = auth.uid()
      and action_type = 'fix_issue'
      and created_at > (current_date - interval '30 days');
    
    return v_count < v_monthly_limit;
  end if;
  
  -- 기타 액션은 허용
  return true;
end;
$$;

COMMIT;
