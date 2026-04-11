import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type { PostSubscriptionBodyCheckout } from "@/types/api";
import type { Subscription, SubscriptionAddon, SubscriptionDetail } from "@/types/database";

export function createSubscription(input: {
  user_id: string;
  plan_id: string;
  next_billing_at?: string;
}): Subscription {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().createSubscription(input);
}

export function checkoutCreateSubscription(input: PostSubscriptionBodyCheckout): Subscription {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().checkoutCreateSubscription(input);
}

export function getSubscriptionDetail(id: string): SubscriptionDetail | null {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().getSubscription(id);
}

export function confirmSubscriptionCycle(cycleId: string, creditToApplyCents?: number) {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().confirmCycle(cycleId, creditToApplyCents);
}

export function setSubscriptionAddon(input: {
  cycle_id: string;
  product_id: string;
  quantity: number;
}): SubscriptionAddon | null {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().upsertAddon(input.cycle_id, input.product_id, input.quantity);
}
