-- Product categories + per-product add-on price (cents; aligns with existing price_cents)

CREATE TABLE public.product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX product_categories_sort_idx ON public.product_categories (is_active, sort_order, name);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.product_categories (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS addon_price_cents INTEGER;

UPDATE public.products
SET addon_price_cents = price_cents
WHERE addon_price_cents IS NULL;

ALTER TABLE public.products
  ALTER COLUMN addon_price_cents SET DEFAULT 0,
  ALTER COLUMN addon_price_cents SET NOT NULL;

DO $$
BEGIN
  ALTER TABLE public.products
    ADD CONSTRAINT products_addon_price_cents_nonneg CHECK (addon_price_cents >= 0);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "product_categories_read_active" ON public.product_categories FOR SELECT USING (is_active = true);
