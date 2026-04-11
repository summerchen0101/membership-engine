import type {
  Order,
  Product,
  ProductCategory,
  Subscription,
  SubscriptionCycle,
  SubscriptionPlan,
  User,
} from "@/types/database";

export function mapPlanRow(r: Record<string, unknown>): SubscriptionPlan {
  return {
    id: r.id as string,
    slug: r.slug as string,
    name: r.name as string,
    description: (r.description as string) ?? null,
    price_cents: r.price_cents as number,
    currency: r.currency as string,
    billing_interval: r.billing_interval as SubscriptionPlan["billing_interval"],
    trial_days: r.trial_days as number,
    metadata: (r.metadata as Record<string, unknown>) ?? {},
    active: r.active as boolean,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export function mapUserRow(r: Record<string, unknown>): User {
  return {
    id: r.id as string,
    email: (r.email as string) ?? null,
    display_name: (r.display_name as string) ?? null,
    avatar_url: (r.avatar_url as string) ?? null,
    phone: (r.phone as string) ?? null,
    address: (r.address as string) ?? null,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export function mapSubscriptionRow(r: Record<string, unknown>): Subscription {
  return {
    id: r.id as string,
    user_id: r.user_id as string,
    plan_id: r.plan_id as string,
    status: r.status as Subscription["status"],
    current_period_start: r.current_period_start as string,
    current_period_end: r.current_period_end as string,
    next_billing_at: r.next_billing_at as string,
    confirmation_lead_days: r.confirmation_lead_days as number,
    metadata: (r.metadata as Record<string, unknown>) ?? {},
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export function mapCycleRow(r: Record<string, unknown>): SubscriptionCycle {
  return {
    id: r.id as string,
    subscription_id: r.subscription_id as string,
    period_start: r.period_start as string,
    period_end: r.period_end as string,
    billing_at: r.billing_at as string,
    status: r.status as SubscriptionCycle["status"],
    notified_at: (r.notified_at as string) ?? null,
    user_action_at: (r.user_action_at as string) ?? null,
    metadata: (r.metadata as Record<string, unknown>) ?? {},
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export function mapCategoryRow(r: Record<string, unknown>): ProductCategory {
  return {
    id: r.id as string,
    name: r.name as string,
    sort_order: r.sort_order as number,
    is_active: r.is_active as boolean,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export function mapProductRow(
  r: Record<string, unknown>,
  category?: ProductCategory | null,
): Product {
  const price = r.price_cents as number;
  const addonRaw = r.addon_price_cents;
  return {
    id: r.id as string,
    sku: r.sku as string,
    name: r.name as string,
    description: (r.description as string) ?? null,
    price_cents: price,
    addon_price_cents: typeof addonRaw === "number" && addonRaw >= 0 ? addonRaw : price,
    currency: (r.currency as string) ?? "TWD",
    type: r.type as Product["type"],
    is_addon_allowed: r.is_addon_allowed as boolean,
    category_id: (r.category_id as string | null) ?? null,
    category: category ?? null,
    active: r.active as boolean,
    metadata: (r.metadata as Record<string, unknown>) ?? {},
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export function mapOrderRow(r: Record<string, unknown>): Order {
  return {
    id: r.id as string,
    subscription_cycle_id: r.subscription_cycle_id as string,
    user_id: r.user_id as string,
    status: r.status as Order["status"],
    subtotal_cents: r.subtotal_cents as number,
    credit_applied_cents: r.credit_applied_cents as number,
    total_cents: r.total_cents as number,
    currency: r.currency as string,
    metadata: (r.metadata as Record<string, unknown>) ?? {},
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    shipped_at: (r.shipped_at as string | null) ?? null,
    tracking_number: (r.tracking_number as string | null) ?? null,
  };
}
