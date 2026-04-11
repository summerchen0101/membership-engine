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
  homepage_slot?: number | null;
  original_price_cents?: number | null;
  recommended?: boolean;
  card_eyebrow?: string | null;
  monthly_credit_cents?: number | null;
  birthday_credit_cents?: number | null;
  member_day_benefit?: string | null;
  benefit_notes?: string | null;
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
    metadata: {
      ...(input.packs_per_month != null
        ? { packs_per_month: Math.max(0, Math.floor(input.packs_per_month)) }
        : {}),
      ...(input.homepage_slot != null
        ? { homepage_slot: Math.max(1, Math.floor(input.homepage_slot)) }
        : {}),
      ...(input.original_price_cents != null
        ? { original_price_cents: Math.max(0, Math.floor(input.original_price_cents)) }
        : {}),
      ...(input.recommended ? { recommended: true } : {}),
      ...(input.card_eyebrow?.trim() ? { card_eyebrow: input.card_eyebrow.trim() } : {}),
      ...(input.monthly_credit_cents != null
        ? { monthly_credit_cents: Math.max(0, Math.floor(input.monthly_credit_cents)) }
        : {}),
      ...(input.birthday_credit_cents != null
        ? { birthday_credit_cents: Math.max(0, Math.floor(input.birthday_credit_cents)) }
        : {}),
      ...(input.member_day_benefit?.trim()
        ? { member_day_benefit: input.member_day_benefit.trim() }
        : {}),
      ...(input.benefit_notes?.trim() ? { benefit_notes: input.benefit_notes.trim() } : {}),
    },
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
  if (patch.homepage_slot !== undefined) {
    if (patch.homepage_slot == null) {
      delete metadata.homepage_slot;
    } else {
      metadata.homepage_slot = Math.max(1, Math.floor(patch.homepage_slot));
    }
  }
  if (patch.original_price_cents !== undefined) {
    if (patch.original_price_cents == null) {
      delete metadata.original_price_cents;
    } else {
      metadata.original_price_cents = Math.max(0, Math.floor(patch.original_price_cents));
    }
  }
  if (patch.recommended !== undefined) {
    if (patch.recommended) metadata.recommended = true;
    else delete metadata.recommended;
  }
  if (patch.card_eyebrow !== undefined) {
    const value = patch.card_eyebrow?.trim();
    if (value) metadata.card_eyebrow = value;
    else delete metadata.card_eyebrow;
  }
  if (patch.monthly_credit_cents !== undefined) {
    if (patch.monthly_credit_cents == null) delete metadata.monthly_credit_cents;
    else metadata.monthly_credit_cents = Math.max(0, Math.floor(patch.monthly_credit_cents));
  }
  if (patch.birthday_credit_cents !== undefined) {
    if (patch.birthday_credit_cents == null) delete metadata.birthday_credit_cents;
    else metadata.birthday_credit_cents = Math.max(0, Math.floor(patch.birthday_credit_cents));
  }
  if (patch.member_day_benefit !== undefined) {
    const value = patch.member_day_benefit?.trim();
    if (value) metadata.member_day_benefit = value;
    else delete metadata.member_day_benefit;
  }
  if (patch.benefit_notes !== undefined) {
    const value = patch.benefit_notes?.trim();
    if (value) metadata.benefit_notes = value;
    else delete metadata.benefit_notes;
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
