import { ensureCheckoutUserProfile } from "@/lib/supabase/checkout-user";
import {
  mapCycleRow,
  mapPlanRow,
  mapSubscriptionRow,
  mapUserRow,
} from "@/lib/supabase/mappers";
import { sbGetProductForAddon, sbIsAddonProductEligible } from "@/lib/supabase/sb-catalog";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { addonUnitPriceCents } from "@/lib/product-pricing";
import { addDays, addMonths, nowIso } from "@/lib/time";
import type { PostSubscriptionBodyCheckout } from "@/types/api";
import type {
  BillingInterval,
  Subscription,
  SubscriptionAddon,
  SubscriptionAddonWithProduct,
  SubscriptionCycle,
  SubscriptionDetail,
  UserCredit,
} from "@/types/database";

function monthsForInterval(interval: BillingInterval): number {
  return interval === "year" ? 12 : 1;
}

async function sbMaybeOpenCycleForSubscription(sub: Subscription): Promise<void> {
  const openAt = addDays(sub.next_billing_at, -sub.confirmation_lead_days);
  if (new Date(nowIso()) < new Date(openAt)) return;

  const supabase = createServiceRoleClient();
  const { data: existing } = await supabase
    .from("subscription_cycles")
    .select("id")
    .eq("subscription_id", sub.id)
    .eq("billing_at", sub.next_billing_at)
    .maybeSingle();
  if (existing) return;

  const t = nowIso();
  const { error } = await supabase.from("subscription_cycles").insert({
    subscription_id: sub.id,
    period_start: sub.current_period_start,
    period_end: sub.current_period_end,
    billing_at: sub.next_billing_at,
    status: "pending",
    notified_at: t,
    user_action_at: null,
    metadata: {},
    created_at: t,
    updated_at: t,
  });
  if (error) throw new Error(error.message);
}

export async function sbCreateSubscription(input: {
  user_id: string;
  plan_id: string;
  next_billing_at?: string;
  metadata?: Record<string, unknown>;
}): Promise<Subscription> {
  const supabase = createServiceRoleClient();
  const { data: plan, error: pe } = await supabase
    .from("subscription_plans")
    .select("*")
    .eq("id", input.plan_id)
    .maybeSingle();
  if (pe) throw new Error(pe.message);
  if (!plan) throw new Error("PLAN_NOT_FOUND");

  const { data: user, error: ue } = await supabase.from("users").select("id").eq("id", input.user_id).maybeSingle();
  if (ue) throw new Error(ue.message);
  if (!user) throw new Error("USER_NOT_FOUND");

  const planRow = mapPlanRow(plan as Record<string, unknown>);
  const t = nowIso();
  const nb = input.next_billing_at ?? t;
  const periodStart = addMonths(nb, -monthsForInterval(planRow.billing_interval));

  const { data: sub, error: se } = await supabase
    .from("subscriptions")
    .insert({
      user_id: input.user_id,
      plan_id: input.plan_id,
      status: "active",
      current_period_start: periodStart,
      current_period_end: nb,
      next_billing_at: nb,
      confirmation_lead_days: 3,
      metadata: input.metadata ?? {},
      created_at: t,
      updated_at: t,
    })
    .select("*")
    .single();
  if (se) throw new Error(se.message);

  const mapped = mapSubscriptionRow(sub as Record<string, unknown>);
  await sbMaybeOpenCycleForSubscription(mapped);
  return mapped;
}

export async function sbCheckoutCreateSubscription(input: PostSubscriptionBodyCheckout): Promise<Subscription> {
  const userId = await ensureCheckoutUserProfile({
    name: input.name,
    phone: input.phone,
    email: input.email,
    address: input.address,
  });
  return sbCreateSubscription({
    user_id: userId,
    plan_id: input.plan_id.trim(),
    next_billing_at: input.next_billing_at,
    metadata: {
      delivery: {
        type: input.delivery_method ?? "home_delivery",
        address: input.address?.trim() || null,
        cvs_subtype: input.cvs_subtype?.trim() || null,
      },
    },
  });
}

export async function sbEnsureCycleForNextBilling(subscriptionId: string): Promise<SubscriptionCycle> {
  const supabase = createServiceRoleClient();
  const { data: sub, error: sErr } = await supabase.from("subscriptions").select("*").eq("id", subscriptionId).maybeSingle();
  if (sErr) throw new Error(sErr.message);
  if (!sub) throw new Error("SUBSCRIPTION_NOT_FOUND");

  const nb = sub.next_billing_at as string;
  const { data: existing } = await supabase
    .from("subscription_cycles")
    .select("*")
    .eq("subscription_id", subscriptionId)
    .eq("billing_at", nb)
    .maybeSingle();
  if (existing) return mapCycleRow(existing as Record<string, unknown>);

  const t = nowIso();
  const { data: created, error: cErr } = await supabase
    .from("subscription_cycles")
    .insert({
      subscription_id: subscriptionId,
      period_start: sub.current_period_start,
      period_end: sub.current_period_end,
      billing_at: nb,
      status: "pending",
      notified_at: t,
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
    })
    .select("*")
    .single();
  if (cErr) throw new Error(cErr.message);
  return mapCycleRow(created as Record<string, unknown>);
}

function mapAddonWithProduct(
  r: Record<string, unknown>,
  product: import("@/types/database").Product,
): SubscriptionAddonWithProduct {
  return {
    id: r.id as string,
    subscription_cycle_id: r.subscription_cycle_id as string,
    subscription_id: (r.subscription_id as string) ?? "",
    product_id: r.product_id as string,
    quantity: r.quantity as number,
    unit_price_cents: r.unit_price_cents as number,
    credit_used_cents: (r.credit_used_cents as number) ?? 0,
    currency: r.currency as string,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    product,
  };
}

export async function sbGetSubscriptionDetail(id: string): Promise<SubscriptionDetail | null> {
  const supabase = createServiceRoleClient();
  const { data: row, error } = await supabase
    .from("subscriptions")
    .select("*, subscription_plans (*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return null;

  const r = row as Record<string, unknown> & { subscription_plans: unknown };
  const sp = r.subscription_plans;
  const planRec = (Array.isArray(sp) ? sp[0] : sp) as Record<string, unknown> | undefined;
  if (!planRec) return null;
  const subscription = mapSubscriptionRow(r);
  const plan = mapPlanRow(planRec);

  const { data: userRow } = await supabase.from("users").select("*").eq("id", subscription.user_id).maybeSingle();
  if (!userRow) return null;
  const user = mapUserRow(userRow as Record<string, unknown>);

  const { data: creditRow } = await supabase
    .from("user_credits")
    .select("*")
    .eq("user_id", subscription.user_id)
    .maybeSingle();
  const credits: UserCredit | null = creditRow
    ? {
        user_id: creditRow.user_id as string,
        balance_cents: creditRow.balance_cents as number,
        updated_at: creditRow.updated_at as string,
      }
    : null;

  const { data: cyclesRaw } = await supabase
    .from("subscription_cycles")
    .select("*")
    .eq("subscription_id", id)
    .order("billing_at", { ascending: false });
  const cycles = (cyclesRaw ?? []).map((c) => mapCycleRow(c as Record<string, unknown>));

  const pending = cycles.find(
    (c) => c.billing_at === subscription.next_billing_at && c.status === "pending",
  );

  let pending_cycle: SubscriptionDetail["pending_cycle"] = null;
  if (pending) {
    const { data: addonRows } = await supabase
      .from("subscription_addons")
      .select("*")
      .eq("subscription_cycle_id", pending.id);
    const addons: SubscriptionAddonWithProduct[] = [];
    for (const ar of addonRows ?? []) {
      const a = ar as Record<string, unknown>;
      const prod = await sbGetProductForAddon(a.product_id as string);
      if (!prod) continue;
      addons.push(mapAddonWithProduct(a, prod));
    }
    pending_cycle = { ...pending, addons };
  }

  return {
    subscription,
    plan,
    user,
    credits,
    pending_cycle,
    recent_cycles: cycles.slice(0, 5),
  };
}

export async function sbConfirmSubscriptionCycle(cycleId: string, creditToApplyCents?: number): Promise<SubscriptionCycle> {
  const supabase = createServiceRoleClient();
  const { data: cycle, error: cErr } = await supabase.from("subscription_cycles").select("*").eq("id", cycleId).maybeSingle();
  if (cErr) throw new Error(cErr.message);
  if (!cycle) throw new Error("CYCLE_NOT_FOUND");
  const mapped = mapCycleRow(cycle as Record<string, unknown>);
  if (mapped.status !== "pending") throw new Error("CYCLE_NOT_PENDING");

  const t = nowIso();
  const metadata: Record<string, unknown> = {
    ...(mapped.metadata ?? {}),
    confirmation: { source: "user" as const, resolved_at: t },
  };
  if (creditToApplyCents != null && creditToApplyCents > 0) {
    metadata.credit_to_apply_cents = creditToApplyCents;
  }

  const { data: updated, error: uErr } = await supabase
    .from("subscription_cycles")
    .update({
      status: "confirmed",
      user_action_at: t,
      metadata,
      updated_at: t,
    })
    .eq("id", cycleId)
    .select("*")
    .single();
  if (uErr) throw new Error(uErr.message);
  return mapCycleRow(updated as Record<string, unknown>);
}

export async function sbSetSubscriptionAddon(input: {
  cycle_id: string;
  product_id: string;
  quantity: number;
}): Promise<SubscriptionAddon | null> {
  const supabase = createServiceRoleClient();
  const { data: cycle, error: cErr } = await supabase
    .from("subscription_cycles")
    .select("*")
    .eq("id", input.cycle_id)
    .maybeSingle();
  if (cErr) throw new Error(cErr.message);
  if (!cycle) throw new Error("CYCLE_NOT_FOUND");
  if ((cycle as { status: string }).status !== "pending") throw new Error("CYCLE_NOT_PENDING");

  const subId = (cycle as { subscription_id: string }).subscription_id;

  if (input.quantity <= 0) {
    await supabase
      .from("subscription_addons")
      .delete()
      .eq("subscription_cycle_id", input.cycle_id)
      .eq("product_id", input.product_id);
    return null;
  }

  const ok = await sbIsAddonProductEligible(input.product_id);
  if (!ok) throw new Error("PRODUCT_NOT_ALLOWED");

  const product = await sbGetProductForAddon(input.product_id);
  if (!product?.active) throw new Error("PRODUCT_NOT_ALLOWED");

  const unit = addonUnitPriceCents(product);
  const t = nowIso();

  const { data: upserted, error: aErr } = await supabase
    .from("subscription_addons")
    .upsert(
      {
        subscription_cycle_id: input.cycle_id,
        subscription_id: subId,
        product_id: input.product_id,
        quantity: input.quantity,
        unit_price_cents: unit,
        credit_used_cents: 0,
        currency: product.currency,
        created_at: t,
        updated_at: t,
      },
      { onConflict: "subscription_cycle_id,product_id" },
    )
    .select("*")
    .single();
  if (aErr) throw new Error(aErr.message);
  const a = upserted as Record<string, unknown>;
  return {
    id: a.id as string,
    subscription_cycle_id: a.subscription_cycle_id as string,
    subscription_id: (a.subscription_id as string) ?? subId,
    product_id: a.product_id as string,
    quantity: a.quantity as number,
    unit_price_cents: a.unit_price_cents as number,
    credit_used_cents: (a.credit_used_cents as number) ?? 0,
    currency: a.currency as string,
    created_at: a.created_at as string,
    updated_at: a.updated_at as string,
  };
}
