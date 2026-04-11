-- membership-engine MVP schema
-- Run in Supabase SQL editor or via supabase db push

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE public.subscription_status AS ENUM ('active', 'paused', 'cancelled');
CREATE TYPE public.subscription_cycle_status AS ENUM (
  'pending',
  'confirmed',
  'auto_confirmed',
  'billed',
  'skipped'
);
CREATE TYPE public.order_status AS ENUM ('draft', 'paid', 'fulfilled', 'cancelled');
CREATE TYPE public.product_type AS ENUM ('subscription_box', 'addon', 'digital');
CREATE TYPE public.billing_interval AS ENUM ('month', 'year');

-- 1. users (app profile; FK to auth.users)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. subscription_plans
CREATE TABLE public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'TWD',
  billing_interval public.billing_interval NOT NULL DEFAULT 'month',
  trial_days INTEGER NOT NULL DEFAULT 0 CHECK (trial_days >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. subscriptions
CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans (id),
  status public.subscription_status NOT NULL DEFAULT 'active',
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  next_billing_at TIMESTAMPTZ NOT NULL,
  confirmation_lead_days INTEGER NOT NULL DEFAULT 3 CHECK (confirmation_lead_days >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX subscriptions_user_id_idx ON public.subscriptions (user_id);
CREATE INDEX subscriptions_next_billing_at_idx ON public.subscriptions (next_billing_at);

-- 4. subscription_cycles
CREATE TABLE public.subscription_cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.subscriptions (id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  billing_at TIMESTAMPTZ NOT NULL,
  status public.subscription_cycle_status NOT NULL DEFAULT 'pending',
  notified_at TIMESTAMPTZ,
  user_action_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, billing_at)
);

CREATE INDEX subscription_cycles_subscription_id_idx ON public.subscription_cycles (subscription_id);

-- 6. products
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'TWD',
  type public.product_type NOT NULL DEFAULT 'addon',
  is_addon_allowed BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. subscription_addons (selections for a billing cycle)
CREATE TABLE public.subscription_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_cycle_id UUID NOT NULL REFERENCES public.subscription_cycles (id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products (id),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'TWD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subscription_cycle_id, product_id)
);

-- 5. orders
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_cycle_id UUID NOT NULL REFERENCES public.subscription_cycles (id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  status public.order_status NOT NULL DEFAULT 'draft',
  subtotal_cents INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
  credit_applied_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_applied_cents >= 0),
  total_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'TWD',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX orders_user_id_idx ON public.orders (user_id);

-- 8. user_credits
CREATE TABLE public.user_credits (
  user_id UUID PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  balance_cents INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS (enable; tune policies per product — MVP baseline)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_cycles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;

-- Example policies: users read/write own rows (service role bypasses RLS)
CREATE POLICY "users_select_own" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "users_update_own" ON public.users FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "plans_read_all" ON public.subscription_plans FOR SELECT USING (active = true);

CREATE POLICY "subs_select_own" ON public.subscriptions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "subs_insert_own" ON public.subscriptions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "subs_update_own" ON public.subscriptions FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "cycles_select_via_sub" ON public.subscription_cycles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.id = subscription_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY "cycles_insert_via_sub" ON public.subscription_cycles FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.id = subscription_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY "cycles_update_via_sub" ON public.subscription_cycles FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.id = subscription_id AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "orders_select_own" ON public.orders FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "orders_insert_own" ON public.orders FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "products_read_active" ON public.products FOR SELECT USING (active = true);

CREATE POLICY "addons_select_via_cycle" ON public.subscription_addons FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.subscription_cycles c
      JOIN public.subscriptions s ON s.id = c.subscription_id
      WHERE c.id = subscription_cycle_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY "addons_insert_via_cycle" ON public.subscription_addons FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.subscription_cycles c
      JOIN public.subscriptions s ON s.id = c.subscription_id
      WHERE c.id = subscription_cycle_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY "addons_update_via_cycle" ON public.subscription_addons FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.subscription_cycles c
      JOIN public.subscriptions s ON s.id = c.subscription_id
      WHERE c.id = subscription_cycle_id AND s.user_id = auth.uid()
    )
  );
CREATE POLICY "addons_delete_via_cycle" ON public.subscription_addons FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.subscription_cycles c
      JOIN public.subscriptions s ON s.id = c.subscription_id
      WHERE c.id = subscription_cycle_id AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "credits_select_own" ON public.user_credits FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "credits_insert_own" ON public.user_credits FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "credits_update_own" ON public.user_credits FOR UPDATE USING (auth.uid() = user_id);
