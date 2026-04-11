import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type { SubscriptionPlan } from "@/types/database";

export function listPublicSubscriptionPlans(): SubscriptionPlan[] {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().listActiveSubscriptionPlansOrdered();
}
