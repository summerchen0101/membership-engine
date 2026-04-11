import { mapPlanRow } from "@/lib/supabase/mappers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { nowIso } from "@/lib/time";
import type { BillingInterval } from "@/types/database";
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

export async function sbListAdminSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from("subscription_plans").select("*").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapPlanRow(r as Record<string, unknown>));
}

export async function sbCreateSubscriptionPlan(input: {
  slug: string;
  name: string;
  description?: string | null;
  price_cents: number;
  currency?: string;
  billing_interval?: BillingInterval;
  trial_days?: number;
  active?: boolean;
  packs_per_month?: number | null;
}): Promise<SubscriptionPlan> {
  const supabase = createServiceRoleClient();
  const t = nowIso();
  const row = {
    slug: input.slug.trim(),
    name: input.name.trim(),
    description: input.description?.trim() || null,
    price_cents: Math.max(0, Math.floor(input.price_cents)),
    currency: input.currency?.trim() || "TWD",
    billing_interval: input.billing_interval ?? "month",
    trial_days: Math.max(0, Math.floor(input.trial_days ?? 0)),
    metadata:
      input.packs_per_month != null
        ? { packs_per_month: Math.max(0, Math.floor(input.packs_per_month)) }
        : {},
    active: input.active !== false,
    created_at: t,
    updated_at: t,
  };
  const { data, error } = await supabase.from("subscription_plans").insert(row).select("*").single();
  if (error) {
    if (error.code === "23505") throw new Error("PLAN_SLUG_EXISTS");
    throw new Error(error.message);
  }
  return mapPlanRow(data as Record<string, unknown>);
}

export async function sbUpdateSubscriptionPlan(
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
  },
): Promise<SubscriptionPlan | null> {
  const supabase = createServiceRoleClient();
  const { data: existing, error: existingError } = await supabase
    .from("subscription_plans")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (!existing) return null;

  const current = mapPlanRow(existing as Record<string, unknown>);
  const metadata = { ...current.metadata };
  if (patch.packs_per_month !== undefined) {
    if (patch.packs_per_month == null) {
      delete metadata.packs_per_month;
    } else {
      metadata.packs_per_month = Math.max(0, Math.floor(patch.packs_per_month));
    }
  }

  const updates: Record<string, unknown> = {
    updated_at: nowIso(),
    metadata,
  };
  if (patch.slug !== undefined) updates.slug = patch.slug.trim();
  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.description !== undefined) updates.description = patch.description?.trim() || null;
  if (patch.price_cents !== undefined) updates.price_cents = Math.max(0, Math.floor(patch.price_cents));
  if (patch.currency !== undefined) updates.currency = patch.currency.trim() || "TWD";
  if (patch.billing_interval !== undefined) updates.billing_interval = patch.billing_interval;
  if (patch.trial_days !== undefined) updates.trial_days = Math.max(0, Math.floor(patch.trial_days));
  if (patch.active !== undefined) updates.active = patch.active;

  const { data, error } = await supabase
    .from("subscription_plans")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) {
    if (error.code === "23505") throw new Error("PLAN_SLUG_EXISTS");
    throw new Error(error.message);
  }
  if (!data) return null;
  return mapPlanRow(data as Record<string, unknown>);
}
