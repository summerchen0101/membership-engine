import { formatMoney } from "@/lib/format-money";
import type { SubscriptionPlan } from "@/types/database";

function metaNumber(plan: SubscriptionPlan, key: string): number | null {
  const value = plan.metadata?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function metaString(plan: SubscriptionPlan, key: string): string | null {
  const value = plan.metadata?.[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function metaBool(plan: SubscriptionPlan, key: string): boolean {
  return plan.metadata?.[key] === true;
}

export function homepageSlot(plan: SubscriptionPlan): number | null {
  const value = metaNumber(plan, "homepage_slot");
  if (value == null) return null;
  return Math.max(1, Math.floor(value));
}

export function homepageOriginalPriceCents(plan: SubscriptionPlan): number | null {
  return metaNumber(plan, "original_price_cents");
}

export function homepageSavingsLabel(plan: SubscriptionPlan): string | null {
  const original = homepageOriginalPriceCents(plan);
  if (original == null || original <= plan.price_cents) return null;
  return formatMoney(original - plan.price_cents, plan.currency, "zh-TW");
}

export function homepageCardEyebrow(plan: SubscriptionPlan): string {
  return metaString(plan, "card_eyebrow") ?? plan.name;
}

export function isHomepageRecommended(plan: SubscriptionPlan): boolean {
  return metaBool(plan, "recommended");
}

export function planMonthlyCreditCents(plan: SubscriptionPlan): number | null {
  return metaNumber(plan, "monthly_credit_cents");
}

export function planBirthdayCreditCents(plan: SubscriptionPlan): number | null {
  return metaNumber(plan, "birthday_credit_cents");
}

export function planMemberDayBenefit(plan: SubscriptionPlan): string | null {
  return metaString(plan, "member_day_benefit");
}

export function planBenefitNotes(plan: SubscriptionPlan): string | null {
  return metaString(plan, "benefit_notes");
}

export function pickHomepagePlans(plans: SubscriptionPlan[], count = 3): SubscriptionPlan[] {
  const active = plans.filter((plan) => plan.active);
  const slotAssigned = active
    .filter((plan) => homepageSlot(plan) != null)
    .sort((a, b) => {
      const sa = homepageSlot(a) ?? 999;
      const sb = homepageSlot(b) ?? 999;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name);
    });

  const slottedIds = new Set(slotAssigned.map((plan) => plan.id));
  const fallback = active
    .filter((plan) => !slottedIds.has(plan.id))
    .sort((a, b) => {
      const pa = typeof a.metadata?.packs_per_month === "number" ? a.metadata.packs_per_month : 999;
      const pb = typeof b.metadata?.packs_per_month === "number" ? b.metadata.packs_per_month : 999;
      if (pa !== pb) return pa - pb;
      return a.price_cents - b.price_cents;
    });

  return [...slotAssigned, ...fallback].slice(0, count);
}
