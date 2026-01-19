-- [POLICY] Locked Subscription Pricing (v1.0.0 PRO)
-- This script ensures that a user's subscription price is locked from the moment they first subscribe
-- until they cancel. Subsequent price increases in the system will not affect existing subscribers.
-- Refactored to use 'subscription_tiers' as the single source of truth.

-- 1. [REMOVED] subscription_plans table is no longer needed.
-- We use subscription_tiers(monthly_price) directly.

-- 2. Enhance paid_profiles to track locked pricing
ALTER TABLE public.paid_profiles 
ADD COLUMN IF NOT EXISTS subscription_price_locked BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS locked_amount_cents INTEGER,
ADD COLUMN IF NOT EXISTS subscription_started_at TIMESTAMP WITH TIME ZONE;

-- 3. Trigger Function: Lock price on subscription start
CREATE OR REPLACE FUNCTION public.handle_subscription_price_lock()
RETURNS trigger AS $$
DECLARE
  current_tier_price_dollars NUMERIC;
BEGIN
  -- Detect status/tier change
  -- Note: We use subscription_tier (aligned with subscription_tiers table)
  IF (TG_OP = 'UPDATE' AND OLD.subscription_tier = NEW.subscription_tier) THEN
    RETURN NEW;
  END IF;

  -- 1. If moving from 'free' to a paid tier, lock the current price
  IF (NEW.subscription_tier IN ('pro', 'small_team', 'enterprise') AND (OLD.subscription_tier = 'free' OR OLD.subscription_tier IS NULL)) THEN
    -- Fetch the current price from our tiers table
    SELECT monthly_price INTO current_tier_price_dollars 
    FROM public.subscription_tiers 
    WHERE tier_id = NEW.subscription_tier;

    -- Handle manual pricing (Enterprise) or defaults
    IF current_tier_price_dollars IS NOT NULL THEN
        NEW.locked_amount_cents := (current_tier_price_dollars * 100)::INTEGER;
    ELSE
        -- For Enterprise or contact-based pricing, we might leave it null or set a manual flag
        NEW.locked_amount_cents := NULL;
    END IF;

    NEW.subscription_started_at := NOW();
    NEW.subscription_price_locked := TRUE;
    
  -- 2. If moving back to 'free' (cancellation), reset the lock
  ELSIF (NEW.subscription_tier = 'free') THEN
    NEW.locked_amount_cents := NULL;
    NEW.subscription_started_at := NULL;
    NEW.subscription_price_locked := FALSE;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Attach the trigger to paid_profiles
DROP TRIGGER IF EXISTS on_subscription_status_change ON public.paid_profiles;
CREATE TRIGGER on_subscription_status_change
  BEFORE UPDATE ON public.paid_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_subscription_price_lock();

-- 5. Metadata and Comments
COMMENT ON FUNCTION public.handle_subscription_price_lock() IS 'Locks subscription price for existing customers based on subscription_tiers table.';
