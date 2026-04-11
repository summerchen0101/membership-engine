import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import {
  sbCreateSubscriptionPlan,
  sbListAdminSubscriptionPlans,
  sbListPublicSubscriptionPlans,
  sbUpdateSubscriptionPlan,
} from "@/lib/supabase/sb-plans";
import type { BillingInterval } from "@/types/database";
import type { SubscriptionPlan } from "@/types/database";

export async function listPublicSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (isMockDb()) return getMockStore().listActiveSubscriptionPlansOrdered();
  return sbListPublicSubscriptionPlans();
}

export async function listAdminSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (isMockDb()) return getMockStore().listAdminPlans();
  return sbListAdminSubscriptionPlans();
}

export async function createSubscriptionPlan(input: {
  slug: string;
  name: string;
  description?: string | null;
  price_cents: number;
  currency?: string;
  billing_interval?: BillingInterval;
  trial_days?: number;
  active?: boolean;
  packs_per_month?: number | null;
  homepage_slot?: number | null;
  original_price_cents?: number | null;
  recommended?: boolean;
  card_eyebrow?: string | null;
  monthly_credit_cents?: number | null;
  birthday_credit_cents?: number | null;
  member_day_benefit?: string | null;
  benefit_notes?: string | null;
}): Promise<SubscriptionPlan> {
  if (isMockDb()) return getMockStore().createSubscriptionPlan(input);
  return sbCreateSubscriptionPlan(input);
}

export async function updateSubscriptionPlan(
  id: string,
  patch: {
    slug?: string;
    name?: string;
    description?: string | null;
    price_cents?: number;
    currency?: string;
    billing_interval?: BillingInterval;
    trial_days?: number;
    active?: boolean;
    packs_per_month?: number | null;
    homepage_slot?: number | null;
    original_price_cents?: number | null;
    recommended?: boolean;
    card_eyebrow?: string | null;
    monthly_credit_cents?: number | null;
    birthday_credit_cents?: number | null;
    member_day_benefit?: string | null;
    benefit_notes?: string | null;
  },
): Promise<SubscriptionPlan | null> {
  if (isMockDb()) return getMockStore().updateSubscriptionPlan(id, patch);
  return sbUpdateSubscriptionPlan(id, patch);
}
