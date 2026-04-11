-- Line items snapshot for each order (plan + addons at billing time)

CREATE TYPE public.order_line_kind AS ENUM ('subscription_plan', 'addon');

CREATE TABLE public.order_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE,
  kind public.order_line_kind NOT NULL,
  subscription_plan_id UUID REFERENCES public.subscription_plans (id),
  product_id UUID REFERENCES public.products (id),
  name TEXT NOT NULL,
  sku TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX order_line_items_order_id_idx ON public.order_line_items (order_id);

ALTER TABLE public.order_line_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_lines_select_via_order" ON public.order_line_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.user_id = auth.uid()
    )
  );
