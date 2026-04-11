import type { BillingInterval, OrderLineSnapshot, Product, SubscriptionAddon, SubscriptionPlan } from "@/types/database";

export function monthsForBillingInterval(interval: BillingInterval): number {
  return interval === "year" ? 12 : 1;
}

export function buildOrderLineSnapshots(
  plan: SubscriptionPlan,
  addonRows: SubscriptionAddon[],
  getProduct: (id: string) => Product | undefined,
): OrderLineSnapshot[] {
  const lines: OrderLineSnapshot[] = [
    {
      kind: "subscription_plan",
      name: plan.name,
      sku: plan.slug,
      quantity: 1,
      unit_price_cents: plan.price_cents,
      line_total_cents: plan.price_cents,
      subscription_plan_id: plan.id,
    },
  ];

  const sorted = [...addonRows].sort((a, b) => {
    const pa = getProduct(a.product_id);
    const pb = getProduct(b.product_id);
    return (pa?.sku ?? a.product_id).localeCompare(pb?.sku ?? b.product_id);
  });

  for (const row of sorted) {
    const product = getProduct(row.product_id);
    const lineTotal = row.unit_price_cents * row.quantity;
    lines.push({
      kind: "addon",
      name: product?.name ?? "加購品（資料缺失）",
      sku: product?.sku ?? null,
      quantity: row.quantity,
      unit_price_cents: row.unit_price_cents,
      line_total_cents: lineTotal,
      product_id: row.product_id,
    });
  }

  return lines;
}

export function sumLineTotals(lines: OrderLineSnapshot[]): number {
  return lines.reduce((s, l) => s + l.line_total_cents, 0);
}

export function creditRequestedFromCycleMetadata(metadata: Record<string, unknown>): number {
  const raw = metadata?.credit_to_apply_cents;
  return typeof raw === "number" && raw > 0 ? raw : 0;
}

/** Clamp: cannot exceed balance, subtotal, or requested. */
export function computeCreditAppliedCents(
  balanceCents: number,
  subtotalCents: number,
  requestedCents: number,
): number {
  return Math.max(0, Math.min(balanceCents, subtotalCents, requestedCents));
}

export function computeOrderTotalCents(subtotalCents: number, creditAppliedCents: number): number {
  return Math.max(0, subtotalCents - creditAppliedCents);
}

export function sumAddonCreditUsedCents(addonRows: SubscriptionAddon[]): number {
  return addonRows.reduce((s, a) => s + Math.max(0, a.credit_used_cents ?? 0), 0);
}

/**
 * Plan-level credit from cycle metadata (legacy confirm), applied at billing time.
 * Must not exceed remaining subtotal after addon-prepaid credits are accounted for.
 */
export function computePlanCreditAppliedAtBilling(
  balanceCents: number,
  subtotalCents: number,
  addonPrepaidCents: number,
  planRequestedCents: number,
): number {
  const remaining = Math.max(0, subtotalCents - Math.max(0, addonPrepaidCents));
  return Math.max(0, Math.min(balanceCents, remaining, Math.max(0, planRequestedCents)));
}
