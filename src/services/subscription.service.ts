import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import {
  sbCheckoutCreateSubscription,
  sbConfirmSubscriptionCycle,
  sbCreateSubscription,
  sbGetSubscriptionDetail,
  sbSetSubscriptionAddon,
} from "@/lib/supabase/sb-subscriptions";
import type { PostSubscriptionBodyCheckout } from "@/types/api";
import type {
  Subscription,
  SubscriptionAddon,
  SubscriptionCycle,
  SubscriptionDetail,
} from "@/types/database";

export async function createSubscription(input: {
  user_id: string;
  plan_id: string;
  next_billing_at?: string;
}): Promise<Subscription> {
  if (isMockDb()) return getMockStore().createSubscription(input);
  return sbCreateSubscription(input);
}

export async function checkoutCreateSubscription(input: PostSubscriptionBodyCheckout): Promise<Subscription> {
  if (isMockDb()) return getMockStore().checkoutCreateSubscription(input);
  return sbCheckoutCreateSubscription(input);
}

export async function getSubscriptionDetail(id: string): Promise<SubscriptionDetail | null> {
  if (isMockDb()) return getMockStore().getSubscription(id);
  return sbGetSubscriptionDetail(id);
}

export async function confirmSubscriptionCycle(
  cycleId: string,
  creditToApplyCents?: number,
): Promise<SubscriptionCycle> {
  if (isMockDb()) return getMockStore().confirmCycle(cycleId, creditToApplyCents);
  return sbConfirmSubscriptionCycle(cycleId, creditToApplyCents);
}

export async function setSubscriptionAddon(input: {
  cycle_id: string;
  product_id: string;
  quantity: number;
}): Promise<SubscriptionAddon | null> {
  if (isMockDb()) return getMockStore().upsertAddon(input.cycle_id, input.product_id, input.quantity);
  return sbSetSubscriptionAddon(input);
}
