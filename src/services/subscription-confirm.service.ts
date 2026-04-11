import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import { addonUnitPriceCents } from "@/lib/product-pricing";
import { nowIso } from "@/lib/time";
import type { PostSubscriptionConfirmBody } from "@/types/api";
import type { Product, SubscriptionCycle, SubscriptionPlan, Subscription } from "@/types/database";

export interface SubscriptionConfirmAddonLine {
  product_id: string;
  quantity: number;
  credit_used_cents: number;
}

export interface GetSubscriptionConfirmPayload {
  subscription: Subscription;
  plan: SubscriptionPlan;
  /** Same as `billing_at` in DB — bill / ship anchor for this period. */
  cycle_date: string;
  cycle: SubscriptionCycle;
  available_credit_cents: number;
  addon_products: Product[];
  /** Current pending selections on this cycle (after ensure). */
  existing_addons: SubscriptionConfirmAddonLine[];
}

export function getSubscriptionConfirmPayload(subscriptionId: string): GetSubscriptionConfirmPayload {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  const store = getMockStore();
  store.syncEngine();

  const subscription = store.subscriptions.get(subscriptionId);
  if (!subscription) throw new Error("SUBSCRIPTION_NOT_FOUND");

  const plan = store.plans.get(subscription.plan_id);
  const user = store.users.get(subscription.user_id);
  if (!plan || !user) throw new Error("SUBSCRIPTION_NOT_FOUND");

  const cycle = store.ensureCycleForNextBilling(subscriptionId);
  const balance = store.credits.get(user.id)?.balance_cents ?? 0;
  const addon_products = store.listAddonProducts();
  const addonRows = [...store.addons.values()].filter((a) => a.subscription_cycle_id === cycle.id);
  const existing_addons: SubscriptionConfirmAddonLine[] = addonRows.map((a) => ({
    product_id: a.product_id,
    quantity: a.quantity,
    credit_used_cents: a.credit_used_cents ?? 0,
  }));

  return {
    subscription,
    plan,
    cycle_date: cycle.billing_at,
    cycle,
    available_credit_cents: balance,
    addon_products,
    existing_addons,
  };
}

export function submitSubscriptionConfirm(body: PostSubscriptionConfirmBody): { cycle_id: string; status: "confirmed" } {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  const store = getMockStore();
  store.syncEngine();

  const sub = store.subscriptions.get(body.subscription_id);
  if (!sub) throw new Error("SUBSCRIPTION_NOT_FOUND");

  const cycle = store.cycles.get(body.cycle_id);
  if (!cycle) throw new Error("CYCLE_NOT_FOUND");
  if (cycle.subscription_id !== sub.id) throw new Error("CYCLE_WRONG_SUBSCRIPTION");
  if (cycle.status !== "pending") throw new Error("CYCLE_NOT_PENDING");

  const seen = new Set<string>();
  for (const line of body.addons) {
    if (seen.has(line.product_id)) throw new Error("DUPLICATE_ADDON_PRODUCT");
    seen.add(line.product_id);
  }

  const userId = sub.user_id;
  const balance = store.credits.get(userId)?.balance_cents ?? 0;
  let totalCreditRequested = 0;

  const normalized: {
    product_id: string;
    quantity: number;
    credit_used_cents: number;
    unit_price_cents: number;
    currency: string;
  }[] = [];

  for (const line of body.addons) {
    const q = Math.max(0, Math.floor(line.quantity ?? 0));
    const credit = Math.max(0, Math.floor(line.credit_used_cents ?? line.credit_used ?? 0));
    if (q === 0) {
      if (credit > 0) throw new Error("CREDIT_WITHOUT_QUANTITY");
      continue;
    }
    const product = store.products.get(line.product_id);
    if (!product || !store.isAddonEligibleForCatalog(product)) throw new Error("PRODUCT_NOT_ALLOWED");
    const unit = addonUnitPriceCents(product);
    const lineTotal = unit * q;
    if (credit > lineTotal) throw new Error("CREDIT_EXCEEDS_LINE");
    totalCreditRequested += credit;
    normalized.push({
      product_id: line.product_id,
      quantity: q,
      credit_used_cents: credit,
      unit_price_cents: unit,
      currency: product.currency,
    });
  }

  if (totalCreditRequested > balance) throw new Error("CREDIT_EXCEEDS_BALANCE");

  store.deleteAddonsForCycle(cycle.id);

  const t = nowIso();
  for (const row of normalized) {
    const id = crypto.randomUUID();
    store.addons.set(id, {
      id,
      subscription_cycle_id: cycle.id,
      subscription_id: sub.id,
      product_id: row.product_id,
      quantity: row.quantity,
      unit_price_cents: row.unit_price_cents,
      credit_used_cents: row.credit_used_cents,
      currency: row.currency,
      created_at: t,
      updated_at: t,
    });
  }

  const creditRow = store.credits.get(userId);
  if (creditRow && totalCreditRequested > 0) {
    creditRow.balance_cents -= totalCreditRequested;
    creditRow.updated_at = t;
  }

  const metadata: Record<string, unknown> = {
    ...cycle.metadata,
    confirmation: { source: "user" as const, resolved_at: t },
    addon_credit_committed_cents: totalCreditRequested,
  };

  store.cycles.set(cycle.id, {
    ...cycle,
    status: "confirmed",
    user_action_at: t,
    metadata,
    updated_at: t,
  });

  return { cycle_id: cycle.id, status: "confirmed" };
}
