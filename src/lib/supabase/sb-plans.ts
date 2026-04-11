import { mapPlanRow } from "@/lib/supabase/mappers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { SubscriptionPlan } from "@/types/database";

export async function sbListPublicSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("subscription_plans")
    .select("*")
    .eq("active", true)
    .order("name");
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((r) => mapPlanRow(r as Record<string, unknown>));
  return rows.sort((a, b) => {
    const pa = typeof a.metadata?.packs_per_month === "number" ? a.metadata.packs_per_month : 0;
    const pb = typeof b.metadata?.packs_per_month === "number" ? b.metadata.packs_per_month : 0;
    return pa - pb;
  });
}
