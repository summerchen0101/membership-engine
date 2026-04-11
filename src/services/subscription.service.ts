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
  return sbCreateSubscription(input);
}

export async function checkoutCreateSubscription(input: PostSubscriptionBodyCheckout): Promise<Subscription> {
  return sbCheckoutCreateSubscription(input);
}

export async function getSubscriptionDetail(id: string): Promise<SubscriptionDetail | null> {
  return sbGetSubscriptionDetail(id);
}

export async function confirmSubscriptionCycle(
  cycleId: string,
  creditToApplyCents?: number,
): Promise<SubscriptionCycle> {
  return sbConfirmSubscriptionCycle(cycleId, creditToApplyCents);
}

export async function setSubscriptionAddon(input: {
  cycle_id: string;
  product_id: string;
  quantity: number;
}): Promise<SubscriptionAddon | null> {
  return sbSetSubscriptionAddon(input);
}
