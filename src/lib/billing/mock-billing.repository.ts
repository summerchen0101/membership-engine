import { mockNotifyOrderCreated } from "@/lib/notifications";
import { getMockStore } from "@/lib/mock-store";
import { nowIso } from "@/lib/time";
import type {
  AdvanceSubscriptionBillingInput,
  BillingRepository,
  CreateCycleInput,
  CreateOrderWithItemsInput,
  SubscriptionBillingContext,
} from "@/lib/billing/billing-repository.interface";
import type { Order, Product, Subscription, SubscriptionAddon, SubscriptionCycle } from "@/types/database";
import { monthsForBillingInterval } from "@/lib/billing/billing-calculations";
import { addMonths } from "@/lib/time";

export class MockBillingRepository implements BillingRepository {
  async listActiveSubscriptions(): Promise<Subscription[]> {
    const store = getMockStore();
    return [...store.subscriptions.values()].filter((s) => s.status === "active");
  }

  async getSubscriptionBillingContext(subscriptionId: string): Promise<SubscriptionBillingContext | null> {
    const store = getMockStore();
    const subscription = store.subscriptions.get(subscriptionId);
    if (!subscription) return null;
    const plan = store.plans.get(subscription.plan_id);
    if (!plan) return null;
    return { subscription, plan, user_id: subscription.user_id };
  }

  async orderExistsForCycle(cycleId: string): Promise<boolean> {
    const store = getMockStore();
    return [...store.orders.values()].some((o) => o.subscription_cycle_id === cycleId);
  }

  async findCycleBySubscriptionAndBillingAt(
    subscriptionId: string,
    billingAt: string,
  ): Promise<SubscriptionCycle | null> {
    const store = getMockStore();
    const c = [...store.cycles.values()].find(
      (x) => x.subscription_id === subscriptionId && x.billing_at === billingAt,
    );
    return c ?? null;
  }

  async createCycle(input: CreateCycleInput): Promise<SubscriptionCycle> {
    const store = getMockStore();
    const t = nowIso();
    const cycle: SubscriptionCycle = {
      id: crypto.randomUUID(),
      subscription_id: input.subscription_id,
      period_start: input.period_start,
      period_end: input.period_end,
      billing_at: input.billing_at,
      status: "pending",
      notified_at: t,
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    store.cycles.set(cycle.id, cycle);
    return cycle;
  }

  async getCycleById(cycleId: string): Promise<SubscriptionCycle | null> {
    return getMockStore().cycles.get(cycleId) ?? null;
  }

  async confirmCycleFromBillingJob(cycleId: string): Promise<SubscriptionCycle | null> {
    const store = getMockStore();
    const cycle = store.cycles.get(cycleId);
    if (!cycle) return null;
    if (cycle.status !== "pending") return cycle;
    const t = nowIso();
    const updated: SubscriptionCycle = {
      ...cycle,
      status: "confirmed",
      metadata: {
        ...cycle.metadata,
        confirmation: { source: "billing_job" as const, resolved_at: t },
      },
      updated_at: t,
    };
    store.cycles.set(cycleId, updated);
    return updated;
  }

  async listAddonsForCycle(cycleId: string): Promise<SubscriptionAddon[]> {
    const store = getMockStore();
    return [...store.addons.values()].filter((a) => a.subscription_cycle_id === cycleId);
  }

  async getProduct(productId: string): Promise<Product | null> {
    return getMockStore().products.get(productId) ?? null;
  }

  async getCreditBalanceCents(userId: string): Promise<number> {
    const row = getMockStore().credits.get(userId);
    return row?.balance_cents ?? 0;
  }

  async applyCreditDeduction(userId: string, amountCents: number): Promise<void> {
    if (amountCents <= 0) return;
    const store = getMockStore();
    const row = store.credits.get(userId);
    if (!row) return;
    row.balance_cents = Math.max(0, row.balance_cents - amountCents);
    row.updated_at = nowIso();
  }

  async createOrderWithItems(input: CreateOrderWithItemsInput): Promise<Order> {
    const store = getMockStore();
    const t = nowIso();
    const order: Order = {
      id: crypto.randomUUID(),
      subscription_cycle_id: input.subscription_cycle_id,
      user_id: input.user_id,
      status: "draft",
      subtotal_cents: input.subtotal_cents,
      credit_applied_cents: input.credit_applied_cents,
      total_cents: input.total_cents,
      currency: input.currency,
      metadata: {
        lines: input.lines,
        subscription_id: input.subscription_id,
        subscription_cycle_id: input.subscription_cycle_id,
      },
      created_at: t,
      updated_at: t,
      shipped_at: null,
      tracking_number: null,
    };
    store.orders.set(order.id, order);
    mockNotifyOrderCreated({
      userId: input.user_id,
      orderId: order.id,
      totalCents: input.total_cents,
      lineCount: input.lines.length,
      addonLineCount: input.lines.filter((l) => l.kind === "addon").length,
    });
    return order;
  }

  async markCycleBilled(cycleId: string): Promise<void> {
    const store = getMockStore();
    const c = store.cycles.get(cycleId);
    if (!c) return;
    store.cycles.set(cycleId, { ...c, status: "billed", updated_at: nowIso() });
  }

  async advanceSubscriptionBilling(input: AdvanceSubscriptionBillingInput): Promise<Subscription> {
    const store = getMockStore();
    const sub = store.subscriptions.get(input.subscription_id);
    if (!sub) throw new Error("SUBSCRIPTION_NOT_FOUND");
    const months = monthsForBillingInterval(input.billing_interval);
    const newEnd = addMonths(input.current_period_end, months);
    const t = nowIso();
    const next: Subscription = {
      ...sub,
      current_period_start: sub.current_period_end,
      current_period_end: newEnd,
      next_billing_at: newEnd,
      updated_at: t,
    };
    store.subscriptions.set(sub.id, next);
    return next;
  }
}
