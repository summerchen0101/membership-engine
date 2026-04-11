CREATE TABLE public.user_credit_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  delta_cents INTEGER NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX user_credit_adjustments_user_created_idx
  ON public.user_credit_adjustments (user_id, created_at DESC);

ALTER TABLE public.user_credit_adjustments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "credit_adjustments_select_own" ON public.user_credit_adjustments FOR SELECT
  USING (auth.uid() = user_id);
