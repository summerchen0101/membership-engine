import type {
  AdvanceSubscriptionBillingInput,
  BillingRepository,
  CreateCycleInput,
  CreateOrderWithItemsInput,
  SubscriptionBillingContext,
} from "@/lib/billing/billing-repository.interface";
import { monthsForBillingInterval } from "@/lib/billing/billing-calculations";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { addMonths, nowIso } from "@/lib/time";
import type { Order, Product, Subscription, SubscriptionAddon, SubscriptionCycle, SubscriptionPlan } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

type SubRow = {
  id: string;
  user_id: string;
  plan_id: string;
  status: Subscription["status"];
  current_period_start: string;
  current_period_end: string;
  next_billing_at: string;
  confirmation_lead_days: number;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

type PlanRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_cents: number;
  currency: string;
  billing_interval: SubscriptionPlan["billing_interval"];
  trial_days: number;
  metadata: Record<string, unknown>;
  active: boolean;
  created_at: string;
  updated_at: string;
};

type CycleRow = {
  id: string;
  subscription_id: string;
  period_start: string;
  period_end: string;
  billing_at: string;
  status: SubscriptionCycle["status"];
  notified_at: string | null;
  user_action_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

type AddonRow = {
  id: string;
  subscription_cycle_id: string;
  subscription_id?: string;
  product_id: string;
  quantity: number;
  unit_price_cents: number;
  credit_used_cents?: number;
  currency: string;
  created_at: string;
  updated_at: string;
};

type UserSnapshotRow = {
  display_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
};

function mapSubscription(r: SubRow): Subscription {
  return {
    id: r.id,
    user_id: r.user_id,
    plan_id: r.plan_id,
    status: r.status,
    current_period_start: r.current_period_start,
    current_period_end: r.current_period_end,
    next_billing_at: r.next_billing_at,
    confirmation_lead_days: r.confirmation_lead_days,
    metadata: r.metadata ?? {},
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

function mapPlan(r: PlanRow): SubscriptionPlan {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    price_cents: r.price_cents,
    currency: r.currency,
    billing_interval: r.billing_interval,
    trial_days: r.trial_days,
    metadata: r.metadata ?? {},
    active: r.active,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

function mapCycle(r: CycleRow): SubscriptionCycle {
  return {
    id: r.id,
    subscription_id: r.subscription_id,
    period_start: r.period_start,
    period_end: r.period_end,
    billing_at: r.billing_at,
    status: r.status,
    notified_at: r.notified_at,
    user_action_at: r.user_action_at,
    metadata: r.metadata ?? {},
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

function mapAddon(r: AddonRow): SubscriptionAddon {
  return {
    id: r.id,
    subscription_cycle_id: r.subscription_cycle_id,
    subscription_id: r.subscription_id ?? "",
    product_id: r.product_id,
    quantity: r.quantity,
    unit_price_cents: r.unit_price_cents,
    credit_used_cents: r.credit_used_cents ?? 0,
    currency: r.currency,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export class SupabaseBillingRepository implements BillingRepository {
  private client: SupabaseClient;

  constructor(client?: SupabaseClient) {
    this.client = client ?? createServiceRoleClient();
  }

  async listActiveSubscriptions(): Promise<Subscription[]> {
    const { data, error } = await this.client
      .from("subscriptions")
      .select("*")
      .eq("status", "active");
    if (error) throw new Error(error.message);
    return (data as SubRow[]).map(mapSubscription);
  }

  async getSubscriptionBillingContext(subscriptionId: string): Promise<SubscriptionBillingContext | null> {
    const { data: sub, error: e1 } = await this.client
      .from("subscriptions")
      .select("*")
      .eq("id", subscriptionId)
      .maybeSingle();
    if (e1) throw new Error(e1.message);
    if (!sub) return null;

    const { data: plan, error: e2 } = await this.client
      .from("subscription_plans")
      .select("*")
      .eq("id", (sub as SubRow).plan_id)
      .maybeSingle();
    if (e2) throw new Error(e2.message);
    if (!plan) return null;

    const s = mapSubscription(sub as SubRow);
    return { subscription: s, plan: mapPlan(plan as PlanRow), user_id: s.user_id };
  }

  async subscriptionHasAnyOrder(subscriptionId: string): Promise<boolean> {
    const { data: cycles, error: cycleError } = await this.client
      .from("subscription_cycles")
      .select("id")
      .eq("subscription_id", subscriptionId)
      .limit(50);
    if (cycleError) throw new Error(cycleError.message);

    const cycleIds = ((cycles as { id: string }[] | null) ?? []).map((row) => row.id);
    if (cycleIds.length === 0) return false;

    const { data: orderRow, error: orderError } = await this.client
      .from("orders")
      .select("id")
      .in("subscription_cycle_id", cycleIds)
      .limit(1)
      .maybeSingle();
    if (orderError) throw new Error(orderError.message);
    return orderRow != null;
  }

  async orderExistsForCycle(cycleId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("orders")
      .select("id")
      .eq("subscription_cycle_id", cycleId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data != null;
  }

  async findCycleBySubscriptionAndBillingAt(
    subscriptionId: string,
    billingAt: string,
  ): Promise<SubscriptionCycle | null> {
    const { data, error } = await this.client
      .from("subscription_cycles")
      .select("*")
      .eq("subscription_id", subscriptionId)
      .eq("billing_at", billingAt)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapCycle(data as CycleRow) : null;
  }

  async createCycle(input: CreateCycleInput): Promise<SubscriptionCycle> {
    const t = nowIso();
    const row = {
      subscription_id: input.subscription_id,
      period_start: input.period_start,
      period_end: input.period_end,
      billing_at: input.billing_at,
      status: "pending" as const,
      notified_at: t,
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    const { data, error } = await this.client.from("subscription_cycles").insert(row).select("*").single();
    if (error) throw new Error(error.message);
    return mapCycle(data as CycleRow);
  }

  async getCycleById(cycleId: string): Promise<SubscriptionCycle | null> {
    const { data, error } = await this.client
      .from("subscription_cycles")
      .select("*")
      .eq("id", cycleId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapCycle(data as CycleRow) : null;
  }

  async confirmCycleFromBillingJob(cycleId: string): Promise<SubscriptionCycle | null> {
    const current = await this.getCycleById(cycleId);
    if (!current) return null;
    if (current.status !== "pending") return current;

    const t = nowIso();
    const metadata = {
      ...current.metadata,
      confirmation: { source: "billing_job" as const, resolved_at: t },
    };

    const { data, error } = await this.client
      .from("subscription_cycles")
      .update({
        status: "confirmed",
        metadata,
        updated_at: t,
      })
      .eq("id", cycleId)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (data) return mapCycle(data as CycleRow);
    return this.getCycleById(cycleId);
  }

  async listAddonsForCycle(cycleId: string): Promise<SubscriptionAddon[]> {
    const { data, error } = await this.client
      .from("subscription_addons")
      .select("*")
      .eq("subscription_cycle_id", cycleId);
    if (error) throw new Error(error.message);
    return ((data as AddonRow[]) ?? []).map(mapAddon);
  }

  async getProduct(productId: string): Promise<Product | null> {
    const { data, error } = await this.client.from("products").select("*").eq("id", productId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const r = data as Record<string, unknown>;
    const addonRaw = r.addon_price_cents;
    const priceCents = r.price_cents as number;
    return {
      id: r.id as string,
      sku: r.sku as string,
      name: r.name as string,
      description: (r.description as string) ?? null,
      price_cents: priceCents,
      addon_price_cents:
        typeof addonRaw === "number" && addonRaw >= 0 ? addonRaw : priceCents,
      currency: r.currency as string,
      type: r.type as Product["type"],
      is_addon_allowed: r.is_addon_allowed as boolean,
      category_id: (r.category_id as string | null) ?? null,
      active: r.active as boolean,
      metadata: (r.metadata as Record<string, unknown>) ?? {},
      created_at: r.created_at as string,
      updated_at: r.updated_at as string,
    };
  }

  async getCreditBalanceCents(userId: string): Promise<number> {
    const { data, error } = await this.client
      .from("user_credits")
      .select("balance_cents")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const row = data as { balance_cents: number } | null;
    return row?.balance_cents ?? 0;
  }

  async applyCreditDeduction(userId: string, amountCents: number): Promise<void> {
    if (amountCents <= 0) return;
    const balance = await this.getCreditBalanceCents(userId);
    const next = Math.max(0, balance - amountCents);
    const t = nowIso();
    const { error } = await this.client
      .from("user_credits")
      .update({ balance_cents: next, updated_at: t })
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }

  async createOrderWithItems(input: CreateOrderWithItemsInput): Promise<Order> {
    const t = nowIso();
    const isPaid = input.total_cents <= 0;
    const { data: userRow, error: userError } = await this.client
      .from("users")
      .select("display_name, email, phone, address")
      .eq("id", input.user_id)
      .maybeSingle();
    if (userError) throw new Error(userError.message);
    const user = (userRow as UserSnapshotRow | null) ?? null;
    const metadata = {
      lines: input.lines,
      subscription_id: input.subscription_id,
      subscription_cycle_id: input.subscription_cycle_id,
    };

    const { data: orderRow, error: oErr } = await this.client
      .from("orders")
      .insert({
        subscription_cycle_id: input.subscription_cycle_id,
        subscription_id: input.subscription_id,
        user_id: input.user_id,
        status: isPaid ? "paid" : "draft",
        order_status: isPaid ? "processing" : "pending_payment",
        payment_status: isPaid ? "paid" : "unpaid",
        fulfillment_status: "unfulfilled",
        payment_amount_cents: input.total_cents,
        subtotal_cents: input.subtotal_cents,
        credit_applied_cents: input.credit_applied_cents,
        total_cents: input.total_cents,
        currency: input.currency,
        shipping_carrier: input.shipping_carrier ?? null,
        shipping_method: input.shipping_method ?? null,
        recipient_name: input.recipient_name ?? user?.display_name ?? null,
        recipient_phone: input.recipient_phone ?? user?.phone ?? null,
        recipient_email: input.recipient_email ?? user?.email ?? null,
        shipping_address: input.shipping_address ?? user?.address ?? null,
        cvs_store_id: input.cvs_store_id ?? null,
        cvs_store_name: input.cvs_store_name ?? null,
        cvs_store_address: input.cvs_store_address ?? null,
        billing_period_start: input.billing_period_start,
        billing_period_end: input.billing_period_end,
        paid_at: isPaid ? t : null,
        metadata,
        created_at: t,
        updated_at: t,
        shipped_at: null,
        tracking_number: null,
      })
      .select("*")
      .single();

    if (oErr) throw new Error(oErr.message);
    const o = orderRow as Record<string, unknown>;

    const lineRows = input.lines.map((line) => ({
      order_id: o.id as string,
      kind: line.kind,
      subscription_plan_id: line.subscription_plan_id ?? null,
      product_id: line.product_id ?? null,
      name: line.name,
      sku: line.sku,
      quantity: line.quantity,
      unit_price_cents: line.unit_price_cents,
      line_total_cents: line.line_total_cents,
      metadata: {},
    }));

    const { error: lErr } = await this.client.from("order_line_items").insert(lineRows);
    if (lErr) throw new Error(lErr.message);

    return {
      id: o.id as string,
      subscription_cycle_id: o.subscription_cycle_id as string,
      subscription_id: (o.subscription_id as string | null) ?? null,
      user_id: o.user_id as string,
      status: o.status as Order["status"],
      order_status: (o.order_status as Order["order_status"]) ?? (isPaid ? "processing" : "pending_payment"),
      payment_status: (o.payment_status as Order["payment_status"]) ?? (isPaid ? "paid" : "unpaid"),
      fulfillment_status: (o.fulfillment_status as Order["fulfillment_status"]) ?? "unfulfilled",
      subtotal_cents: o.subtotal_cents as number,
      credit_applied_cents: o.credit_applied_cents as number,
      total_cents: o.total_cents as number,
      payment_amount_cents: (o.payment_amount_cents as number) ?? (o.total_cents as number),
      refunded_amount_cents: (o.refunded_amount_cents as number) ?? 0,
      currency: o.currency as string,
      payment_method: (o.payment_method as string | null) ?? null,
      payment_provider: (o.payment_provider as string | null) ?? null,
      merchant_trade_no: (o.merchant_trade_no as string | null) ?? null,
      provider_trade_no: (o.provider_trade_no as string | null) ?? null,
      payment_requested_at: (o.payment_requested_at as string | null) ?? null,
      paid_at: (o.paid_at as string | null) ?? null,
      payment_failed_at: (o.payment_failed_at as string | null) ?? null,
      payment_failure_reason: (o.payment_failure_reason as string | null) ?? null,
      refunded_at: (o.refunded_at as string | null) ?? null,
      shipping_carrier: (o.shipping_carrier as string | null) ?? null,
      shipping_method: (o.shipping_method as string | null) ?? null,
      shipment_no: (o.shipment_no as string | null) ?? null,
      metadata: (o.metadata as Record<string, unknown>) ?? {},
      billing_period_start: (o.billing_period_start as string | null) ?? null,
      billing_period_end: (o.billing_period_end as string | null) ?? null,
      recipient_name: (o.recipient_name as string | null) ?? null,
      recipient_phone: (o.recipient_phone as string | null) ?? null,
      recipient_email: (o.recipient_email as string | null) ?? null,
      shipping_address: (o.shipping_address as string | null) ?? null,
      cvs_store_id: (o.cvs_store_id as string | null) ?? null,
      cvs_store_name: (o.cvs_store_name as string | null) ?? null,
      cvs_store_address: (o.cvs_store_address as string | null) ?? null,
      provider_callback_at: (o.provider_callback_at as string | null) ?? null,
      provider_callback_status: (o.provider_callback_status as string | null) ?? null,
      payment_attempt_count: (o.payment_attempt_count as number) ?? 0,
      last_payment_attempt_at: (o.last_payment_attempt_at as string | null) ?? null,
      created_at: o.created_at as string,
      updated_at: o.updated_at as string,
      shipped_at: (o.shipped_at as string | null) ?? null,
      tracking_number: (o.tracking_number as string | null) ?? null,
      delivered_at: (o.delivered_at as string | null) ?? null,
      return_requested_at: (o.return_requested_at as string | null) ?? null,
      returned_at: (o.returned_at as string | null) ?? null,
    };
  }

  async markCycleBilled(cycleId: string): Promise<void> {
    const t = nowIso();
    const { error } = await this.client
      .from("subscription_cycles")
      .update({ status: "billed", updated_at: t })
      .eq("id", cycleId);
    if (error) throw new Error(error.message);
  }

  async advanceSubscriptionBilling(input: AdvanceSubscriptionBillingInput): Promise<Subscription> {
    const ctx = await this.getSubscriptionBillingContext(input.subscription_id);
    if (!ctx) throw new Error("SUBSCRIPTION_NOT_FOUND");

    const months = monthsForBillingInterval(input.billing_interval);
    const newEnd = addMonths(input.current_period_end, months);
    const t = nowIso();

    const { data, error } = await this.client
      .from("subscriptions")
      .update({
        current_period_start: ctx.subscription.current_period_end,
        current_period_end: newEnd,
        next_billing_at: newEnd,
        updated_at: t,
      })
      .eq("id", input.subscription_id)
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return mapSubscription(data as SubRow);
  }
}
