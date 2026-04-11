ALTER TABLE public.orders
  ADD COLUMN order_status TEXT NOT NULL DEFAULT 'pending_payment',
  ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'unpaid',
  ADD COLUMN fulfillment_status TEXT NOT NULL DEFAULT 'unfulfilled',
  ADD COLUMN payment_method TEXT,
  ADD COLUMN payment_provider TEXT,
  ADD COLUMN merchant_trade_no TEXT,
  ADD COLUMN provider_trade_no TEXT,
  ADD COLUMN payment_requested_at TIMESTAMPTZ,
  ADD COLUMN paid_at TIMESTAMPTZ,
  ADD COLUMN payment_failed_at TIMESTAMPTZ,
  ADD COLUMN payment_failure_reason TEXT,
  ADD COLUMN payment_amount_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN refunded_amount_cents INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN refunded_at TIMESTAMPTZ,
  ADD COLUMN shipping_carrier TEXT,
  ADD COLUMN shipping_method TEXT,
  ADD COLUMN shipment_no TEXT,
  ADD COLUMN delivered_at TIMESTAMPTZ,
  ADD COLUMN return_requested_at TIMESTAMPTZ,
  ADD COLUMN returned_at TIMESTAMPTZ,
  ADD COLUMN recipient_name TEXT,
  ADD COLUMN recipient_phone TEXT,
  ADD COLUMN recipient_email TEXT,
  ADD COLUMN shipping_address TEXT,
  ADD COLUMN cvs_store_id TEXT,
  ADD COLUMN cvs_store_name TEXT,
  ADD COLUMN cvs_store_address TEXT,
  ADD COLUMN provider_callback_at TIMESTAMPTZ,
  ADD COLUMN provider_callback_status TEXT,
  ADD COLUMN payment_attempt_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN last_payment_attempt_at TIMESTAMPTZ,
  ADD COLUMN subscription_id UUID REFERENCES public.subscriptions (id) ON DELETE SET NULL,
  ADD COLUMN billing_period_start TIMESTAMPTZ,
  ADD COLUMN billing_period_end TIMESTAMPTZ;

UPDATE public.orders o
SET
  order_status = CASE
    WHEN o.status = 'cancelled' THEN 'cancelled'
    WHEN o.status = 'fulfilled' THEN 'completed'
    WHEN o.status = 'paid' THEN 'processing'
    ELSE 'pending_payment'
  END,
  payment_status = CASE
    WHEN o.status IN ('paid', 'fulfilled') THEN 'paid'
    WHEN o.status = 'cancelled' THEN 'failed'
    ELSE 'unpaid'
  END,
  fulfillment_status = CASE
    WHEN o.status = 'fulfilled' THEN 'shipped'
    ELSE 'unfulfilled'
  END,
  payment_amount_cents = o.total_cents,
  paid_at = CASE WHEN o.status IN ('paid', 'fulfilled') THEN o.updated_at ELSE NULL END,
  recipient_name = COALESCE(o.recipient_name, u.display_name),
  recipient_phone = COALESCE(o.recipient_phone, u.phone),
  recipient_email = COALESCE(o.recipient_email, u.email),
  shipping_address = COALESCE(o.shipping_address, u.address),
  subscription_id = COALESCE(
    o.subscription_id,
    (
      SELECT sc.subscription_id
      FROM public.subscription_cycles sc
      WHERE sc.id = o.subscription_cycle_id
    )
  ),
  billing_period_start = COALESCE(
    o.billing_period_start,
    (
      SELECT sc.period_start
      FROM public.subscription_cycles sc
      WHERE sc.id = o.subscription_cycle_id
    )
  ),
  billing_period_end = COALESCE(
    o.billing_period_end,
    (
      SELECT sc.period_end
      FROM public.subscription_cycles sc
      WHERE sc.id = o.subscription_cycle_id
    )
  )
FROM public.users u
WHERE u.id = o.user_id;

CREATE INDEX orders_order_status_idx ON public.orders (order_status);
CREATE INDEX orders_payment_status_idx ON public.orders (payment_status);
CREATE INDEX orders_fulfillment_status_idx ON public.orders (fulfillment_status);
CREATE INDEX orders_merchant_trade_no_idx ON public.orders (merchant_trade_no);
CREATE INDEX orders_provider_trade_no_idx ON public.orders (provider_trade_no);
CREATE INDEX orders_subscription_id_idx ON public.orders (subscription_id);
