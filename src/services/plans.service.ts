import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import { sbListPublicSubscriptionPlans } from "@/lib/supabase/sb-plans";
import type { SubscriptionPlan } from "@/types/database";

export async function listPublicSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (isMockDb()) return getMockStore().listActiveSubscriptionPlansOrdered();
  return sbListPublicSubscriptionPlans();
}
