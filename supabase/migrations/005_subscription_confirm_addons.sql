-- Confirm flow: addon rows carry subscription_id + per-line credit; optional list pricing on products via metadata

ALTER TABLE public.subscription_addons
  ADD COLUMN IF NOT EXISTS subscription_id UUID REFERENCES public.subscriptions (id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS credit_used_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_used_cents >= 0);

UPDATE public.subscription_addons sa
SET subscription_id = c.subscription_id
FROM public.subscription_cycles c
WHERE sa.subscription_cycle_id = c.id
  AND (sa.subscription_id IS DISTINCT FROM c.subscription_id);

CREATE TYPE public.user_credit_lot_status AS ENUM ('active', 'used');

CREATE TABLE public.user_credit_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  status public.user_credit_lot_status NOT NULL DEFAULT 'active',
  subscription_cycle_id UUID REFERENCES public.subscription_cycles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ
);

CREATE INDEX user_credit_lots_user_status_idx ON public.user_credit_lots (user_id, status);

-- One-time seed from legacy balance (skip if lots already exist for that user)
INSERT INTO public.user_credit_lots (user_id, amount_cents, status)
SELECT uc.user_id, GREATEST(uc.balance_cents, 0), 'active'::public.user_credit_lot_status
FROM public.user_credits uc
WHERE uc.balance_cents > 0
  AND NOT EXISTS (
    SELECT 1 FROM public.user_credit_lots ucl WHERE ucl.user_id = uc.user_id
  );

ALTER TABLE public.user_credit_lots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "credit_lots_select_own" ON public.user_credit_lots FOR SELECT
  USING (auth.uid() = user_id);
