import { mockNotifyOrderCreated, mockNotifySubscriptionCycleOpened } from "@/lib/notifications";
import { addDays, addMonths, nowIso } from "@/lib/time";
import type {
  BillingInterval,
  Order,
  Product,
  Subscription,
  SubscriptionAddon,
  SubscriptionAddonWithProduct,
  SubscriptionCycle,
  SubscriptionCycleStatus,
  SubscriptionDetail,
  SubscriptionPlan,
  User,
  UserCredit,
} from "@/types/database";

type InternalAddon = SubscriptionAddon & { updated_at: string };

const g = globalThis as unknown as { __membershipMockStore?: MockStore };

function monthsForInterval(interval: BillingInterval): number {
  return interval === "year" ? 12 : 1;
}

export class MockStore {
  users = new Map<string, User>();
  plans = new Map<string, SubscriptionPlan>();
  products = new Map<string, Product>();
  subscriptions = new Map<string, Subscription>();
  cycles = new Map<string, SubscriptionCycle>();
  addons = new Map<string, InternalAddon>();
  orders = new Map<string, Order>();
  credits = new Map<string, UserCredit>();

  private seeded = false;

  constructor() {
    this.seed();
  }

  private seed() {
    if (this.seeded) return;
    this.seeded = true;

    const userId = "11111111-1111-4111-8111-111111111101";
    const planId = "11111111-1111-4111-8111-111111111102";
    const addonTea = "11111111-1111-4111-8111-111111111103";
    const addonSnack = "11111111-1111-4111-8111-111111111104";
    const subId = "11111111-1111-4111-8111-111111111105";

    const t = nowIso();
    const periodStart = addMonths(t, -1);
    const nextBill = addDays(t, 2);

    this.users.set(userId, {
      id: userId,
      email: "demo@example.com",
      display_name: "Demo Member",
      avatar_url: null,
      created_at: t,
      updated_at: t,
    });

    this.plans.set(planId, {
      id: planId,
      slug: "monthly-box",
      name: "每月訂閱盒",
      description: "MVP 預設方案",
      price_cents: 99000,
      currency: "TWD",
      billing_interval: "month",
      trial_days: 0,
      metadata: {},
      active: true,
      created_at: t,
      updated_at: t,
    });

    this.products.set(addonTea, {
      id: addonTea,
      sku: "ADDON-TEA",
      name: "加購：茶包組",
      description: "一組 12 入",
      price_cents: 12000,
      currency: "TWD",
      type: "addon",
      is_addon_allowed: true,
      active: true,
      metadata: {},
      created_at: t,
      updated_at: t,
    });

    this.products.set(addonSnack, {
      id: addonSnack,
      sku: "ADDON-SNACK",
      name: "加購：堅果小包",
      description: "隨盒加購",
      price_cents: 8000,
      currency: "TWD",
      type: "addon",
      is_addon_allowed: true,
      active: true,
      metadata: {},
      created_at: t,
      updated_at: t,
    });

    this.subscriptions.set(subId, {
      id: subId,
      user_id: userId,
      plan_id: planId,
      status: "active",
      current_period_start: periodStart,
      current_period_end: nextBill,
      next_billing_at: nextBill,
      confirmation_lead_days: 3,
      metadata: {},
      created_at: t,
      updated_at: t,
    });

    this.credits.set(userId, {
      user_id: userId,
      balance_cents: 5000,
      updated_at: t,
    });
  }

  listAddonProducts(): Product[] {
    this.seed();
    return [...this.products.values()].filter((p) => p.active && p.is_addon_allowed);
  }

  createSubscription(input: {
    user_id: string;
    plan_id: string;
    next_billing_at?: string;
  }): Subscription {
    this.seed();
    const plan = this.plans.get(input.plan_id);
    if (!plan) throw new Error("PLAN_NOT_FOUND");
    if (!this.users.has(input.user_id)) throw new Error("USER_NOT_FOUND");

    const t = nowIso();
    const id = crypto.randomUUID();
    const nb = input.next_billing_at ?? addDays(t, 2);
    const periodStart = addMonths(nb, -monthsForInterval(plan.billing_interval));

    const sub: Subscription = {
      id,
      user_id: input.user_id,
      plan_id: plan.id,
      status: "active",
      current_period_start: periodStart,
      current_period_end: nb,
      next_billing_at: nb,
      confirmation_lead_days: 3,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.subscriptions.set(id, sub);
    this.openCycleIfDue(sub);
    return sub;
  }

  /** Billing window: now >= next_billing_at - leadDays */
  private openCycleIfDue(sub: Subscription): SubscriptionCycle | null {
    const nb = sub.next_billing_at;
    const openAt = addDays(nb, -sub.confirmation_lead_days);
    if (new Date(nowIso()) < new Date(openAt)) return null;

    const existing = [...this.cycles.values()].find(
      (c) => c.subscription_id === sub.id && c.billing_at === nb,
    );
    if (existing) return existing;

    const t = nowIso();
    const cycle: SubscriptionCycle = {
      id: crypto.randomUUID(),
      subscription_id: sub.id,
      period_start: sub.current_period_start,
      period_end: sub.current_period_end,
      billing_at: nb,
      status: "pending",
      notified_at: t,
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.cycles.set(cycle.id, cycle);
    mockNotifySubscriptionCycleOpened({
      userId: sub.user_id,
      subscriptionId: sub.id,
      cycleId: cycle.id,
      billingAt: nb,
    });
    return cycle;
  }

  private resolveCycleStatusesAndBill(): void {
    const now = new Date(nowIso());
    for (const cycle of [...this.cycles.values()]) {
      if (cycle.status === "billed" || cycle.status === "skipped") continue;
      const billingAt = new Date(cycle.billing_at);
      if (now < billingAt) continue;

      let status: SubscriptionCycleStatus = cycle.status;
      if (status === "pending") {
        status = "auto_confirmed";
        this.patchCycle(cycle.id, { status, updated_at: nowIso() });
      }

      if (status === "confirmed" || status === "auto_confirmed") {
        this.createOrderForCycle(cycle.id);
      }
    }
  }

  private patchCycle(id: string, patch: Partial<SubscriptionCycle>) {
    const c = this.cycles.get(id);
    if (!c) return;
    this.cycles.set(id, { ...c, ...patch });
  }

  private createOrderForCycle(cycleId: string) {
    const cycle = this.cycles.get(cycleId);
    if (!cycle || cycle.status === "billed") return;
    const already = [...this.orders.values()].some((o) => o.subscription_cycle_id === cycleId);
    if (already) return;

    const sub = this.subscriptions.get(cycle.subscription_id);
    if (!sub) return;
    const plan = this.plans.get(sub.plan_id);
    if (!plan) return;

    const addonLines = [...this.addons.values()].filter((a) => a.subscription_cycle_id === cycleId);
    const addonsCents = addonLines.reduce((s, a) => s + a.unit_price_cents * a.quantity, 0);
    const subtotal = plan.price_cents + addonsCents;

    const creditRow = this.credits.get(sub.user_id);
    const balance = creditRow?.balance_cents ?? 0;
    const metaCredit = (cycle.metadata as { credit_to_apply_cents?: number }).credit_to_apply_cents ?? 0;
    const creditApplied = Math.max(0, Math.min(balance, subtotal, metaCredit));

    if (creditApplied > 0 && creditRow) {
      creditRow.balance_cents -= creditApplied;
      creditRow.updated_at = nowIso();
    }

    const total = Math.max(0, subtotal - creditApplied);
    const t = nowIso();
    const order: Order = {
      id: crypto.randomUUID(),
      subscription_cycle_id: cycleId,
      user_id: sub.user_id,
      status: "draft",
      subtotal_cents: subtotal,
      credit_applied_cents: creditApplied,
      total_cents: total,
      currency: plan.currency,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.orders.set(order.id, order);

    this.patchCycle(cycleId, { status: "billed", updated_at: t });

    const months = monthsForInterval(plan.billing_interval);
    const newEnd = addMonths(sub.current_period_end, months);
    this.subscriptions.set(sub.id, {
      ...sub,
      current_period_start: sub.current_period_end,
      current_period_end: newEnd,
      next_billing_at: newEnd,
      updated_at: t,
    });

    mockNotifyOrderCreated({
      userId: sub.user_id,
      orderId: order.id,
      totalCents: total,
    });
  }

  syncEngine(): void {
    this.seed();
    for (const sub of this.subscriptions.values()) {
      if (sub.status !== "active") continue;
      this.openCycleIfDue(sub);
    }
    this.resolveCycleStatusesAndBill();
  }

  getSubscription(id: string): SubscriptionDetail | null {
    this.seed();
    this.syncEngine();

    const subscription = this.subscriptions.get(id);
    if (!subscription) return null;
    const plan = this.plans.get(subscription.plan_id);
    const user = this.users.get(subscription.user_id);
    if (!plan || !user) return null;

    const cycles = [...this.cycles.values()]
      .filter((c) => c.subscription_id === id)
      .sort((a, b) => (a.billing_at < b.billing_at ? 1 : -1));

    const pending = cycles.find((c) => c.billing_at === subscription.next_billing_at && c.status === "pending");

    let pendingWithAddons: SubscriptionDetail["pending_cycle"] = null;
    if (pending) {
      const addonRows = [...this.addons.values()].filter((a) => a.subscription_cycle_id === pending.id);
      const addons: SubscriptionAddonWithProduct[] = addonRows.map((a) => {
        const product = this.products.get(a.product_id)!;
        return { ...a, product };
      });
      pendingWithAddons = { ...pending, addons };
    }

    return {
      subscription,
      plan,
      user,
      credits: this.credits.get(user.id) ?? null,
      pending_cycle: pendingWithAddons,
      recent_cycles: cycles.slice(0, 5),
    };
  }

  confirmCycle(cycleId: string, creditToApplyCents?: number): SubscriptionCycle {
    this.syncEngine();
    const cycle = this.cycles.get(cycleId);
    if (!cycle) throw new Error("CYCLE_NOT_FOUND");
    if (cycle.status !== "pending") throw new Error("CYCLE_NOT_PENDING");

    const t = nowIso();
    const meta =
      creditToApplyCents != null && creditToApplyCents > 0
        ? { ...cycle.metadata, credit_to_apply_cents: creditToApplyCents }
        : cycle.metadata;

    const updated: SubscriptionCycle = {
      ...cycle,
      status: "confirmed",
      user_action_at: t,
      metadata: meta,
      updated_at: t,
    };
    this.cycles.set(cycleId, updated);
    return updated;
  }

  upsertAddon(cycleId: string, productId: string, quantity: number): InternalAddon | null {
    this.syncEngine();
    const cycle = this.cycles.get(cycleId);
    if (!cycle) throw new Error("CYCLE_NOT_FOUND");
    if (cycle.status !== "pending") throw new Error("CYCLE_NOT_PENDING");

    const product = this.products.get(productId);
    if (!product?.active || !product.is_addon_allowed) throw new Error("PRODUCT_NOT_ALLOWED");

    const t = nowIso();
    const existing = [...this.addons.values()].find(
      (a) => a.subscription_cycle_id === cycleId && a.product_id === productId,
    );

    if (quantity <= 0) {
      if (existing) this.addons.delete(existing.id);
      return null;
    }

    if (existing) {
      const row: InternalAddon = {
        ...existing,
        quantity,
        unit_price_cents: product.price_cents,
        currency: product.currency,
        updated_at: t,
      };
      this.addons.set(existing.id, row);
      return row;
    }
    const id = crypto.randomUUID();
    const row: InternalAddon = {
      id,
      subscription_cycle_id: cycleId,
      product_id: productId,
      quantity,
      unit_price_cents: product.price_cents,
      currency: product.currency,
      created_at: t,
      updated_at: t,
    };
    this.addons.set(id, row);
    return row;
  }
}

export function getMockStore(): MockStore {
  if (!g.__membershipMockStore) g.__membershipMockStore = new MockStore();
  return g.__membershipMockStore;
}
