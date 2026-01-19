-- Git Going Cloud Engine Schema
-- Handles usage tracking, quota enforcement, and free/paid plan logic.

-- 1. Usage Logs Table
-- Tracks every analysis request made by a user.
create table if not exists usage_logs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) not null,
  action_type text not null, -- e.g., 'analyze_code', 'fix_issue', 'repo_scan', 'deep_insight'
  target_file text,
  issues_found int default 0,
  created_at timestamptz default now()
);

-- Enable RLS
alter table usage_logs enable row level security;

-- Policy: Users can insert their own logs
drop policy if exists "Users can insert own logs" on usage_logs;
create policy "Users can insert own logs"
  on usage_logs for insert
  with check (auth.uid() = user_id);

-- Policy: Users can view their own logs
drop policy if exists "Users can view own logs" on usage_logs;
create policy "Users can view own logs"
  on usage_logs for select
  using (auth.uid() = user_id);

-- [OPTIONAL] Add is_maintainer column to paid_profiles if not exists
-- alter table paid_profiles add column if not exists is_maintainer boolean default false;


-- 2. Quota Check Function (RPC)
-- Enforces "The Golden Handcuffs" Strategy.
create or replace function check_quota(p_action_type text)
returns boolean
language plpgsql
security definer
as $$
declare
  v_count int;
  v_monthly_limit int := 5; -- Limit: 5 Fixes / Month
  v_subscription_tier text := 'free';
  v_is_maintainer boolean := false;
begin
  -- 1. Get user profile data (Simulated or Joined)
  -- select subscription_status, is_maintainer into v_subscription_tier, v_is_maintainer 
  -- from paid_profiles where id = auth.uid();
  
  -- [PROMETHEUS Logic] Open Source Maintainers get bypass
  if v_is_maintainer then
    return true;
  end if;

  -- 2. Switch Logic based on Action Type
  
  -- [HERMES Logic] Conflict Preview is Unlimited
  if p_action_type = 'analyze_code' then
    return true;
  end if;

  -- [APOLLO Logic] Block Deep Insight & Repo Scan for Free Tier
  if v_subscription_tier = 'free' then
    if p_action_type = 'repo_scan' or p_action_type = 'deep_insight' then
      return false; -- Blocked
    end if;
  end if;

  -- [HERMES Logic] Auto-Fix is Limited (Quota Check)
  if p_action_type = 'fix_issue' then
    -- Check Monthly Usage
    select count(*)
    into v_count
    from usage_logs
    where user_id = auth.uid()
    and action_type = 'fix_issue'
    and created_at > (current_date - interval '30 days'); -- Rolling 30 day window

    if v_count < v_monthly_limit then
      return true;
    else
      return false;
    end if;
  end if;

  -- Default: Allow other actions
  return true;
end;
$$;


-- 3. Increment Usage Function (RPC)
-- Logs usage and returns the remaining quota.
create or replace function log_usage(p_action_type text, p_target_file text, p_issues_found int)
returns json
language plpgsql
security definer
as $$
declare
  v_monthly_limit int := 5;
  v_count int;
  v_remaining int;
begin
  -- 1. Insert Log
  insert into usage_logs (user_id, action_type, target_file, issues_found)
  values (auth.uid(), p_action_type, p_target_file, p_issues_found);

  -- 2. Logic: Only calculate remaining quota for 'fix_issue'
  if p_action_type = 'fix_issue' then
      select count(*)
      into v_count
      from usage_logs
      where user_id = auth.uid()
      and action_type = 'fix_issue'
      and created_at > (current_date - interval '30 days');

      v_remaining := greatest(0, v_monthly_limit - v_count);
  else
      -- Limited actions or unlimited actions don't burn 'fix' quota directly, 
      -- but we return current fix quota status anyway for UI updates.
      select count(*)
      into v_count
      from usage_logs
      where user_id = auth.uid()
      and action_type = 'fix_issue'
      and created_at > (current_date - interval '30 days');
      
      v_remaining := greatest(0, v_monthly_limit - v_count);
  end if;

  -- 3. Return status
  return json_build_object(
    'success', true,
    'usage_count', v_count,
    'remaining_quota', v_remaining,
    'limit', v_monthly_limit,
    'action_logged', p_action_type
  );
end;
$$;
