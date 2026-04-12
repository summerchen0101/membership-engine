import type { BillingRepository } from "@/lib/billing/billing-repository.interface";
import {
  buildOrderLineSnapshots,
  computeOrderTotalCents,
  computePlanCreditAppliedAtBilling,
  creditRequestedFromCycleMetadata,
  sumAddonCreditUsedCents,
  sumLineTotals,
} from "@/lib/billing/billing-calculations";
import { isSubscriptionBillingDue } from "@/lib/billing/billing-utils";
import { notifyOrderCreatedEmail } from "@/lib/notifications";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { SupabaseBillingRepository } from "@/lib/billing/supabase-billing.repository";
import type { BillingJobReport, SubscriptionBillingResult } from "@/types/billing-job";
import type { Product, SubscriptionCycle } from "@/types/database";

type DeliveryMetadata = {
  type?: "home_delivery" | "cvs_pickup";
  address?: string | null;
  cvs_subtype?: string | null;
  cvs_store_id?: string | null;
  cvs_store_name?: string | null;
  cvs_store_address?: string | null;
};

function readDeliveryMetadata(subscriptionMetadata: Record<string, unknown> | null | undefined): DeliveryMetadata {
  const raw = subscriptionMetadata?.delivery;
  if (!raw || typeof raw !== "object") return {};
  const delivery = raw as Record<string, unknown>;
  return {
    type:
      delivery.type === "home_delivery" || delivery.type === "cvs_pickup"
        ? delivery.type
        : undefined,
    address: typeof delivery.address === "string" ? delivery.address : null,
    cvs_subtype: typeof delivery.cvs_subtype === "string" ? delivery.cvs_subtype : null,
    cvs_store_id: typeof delivery.cvs_store_id === "string" ? delivery.cvs_store_id : null,
    cvs_store_name: typeof delivery.cvs_store_name === "string" ? delivery.cvs_store_name : null,
    cvs_store_address:
      typeof delivery.cvs_store_address === "string" ? delivery.cvs_store_address : null,
  };
}

export function getBillingRepository(): BillingRepository {
  return new SupabaseBillingRepository();
}

function result(
  subscription_id: string,
  outcome: SubscriptionBillingResult["outcome"],
  extra?: Partial<SubscriptionBillingResult>,
): SubscriptionBillingResult {
  return { subscription_id, outcome, ...extra };
}

async function recordBillingJobRun(
  report: BillingJobReport,
  source: "cron" | "admin_manual",
): Promise<void> {
  try {
    const supabase = createServiceRoleClient();
    const billedCount = report.results.filter((item) => item.outcome === "billed").length;
    const errorCount = report.results.filter((item) => item.outcome === "error").length;
    const skippedCount = report.results.length - billedCount - errorCount;
    const summary = `掃描 ${report.processed_subscription_ids.length} 筆 / 成功 ${billedCount} / 略過 ${skippedCount} / 失敗 ${errorCount}`;
    await supabase.from("billing_job_runs").insert({
      source,
      dry_run: report.dry_run,
      started_at: report.as_of,
      finished_at: new Date().toISOString(),
      status: errorCount > 0 ? "partial" : "completed",
      processed_count: report.processed_subscription_ids.length,
      billed_count: billedCount,
      skipped_count: skippedCount,
      error_count: errorCount,
      summary,
      report,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[billing-job-runs] failed to persist", {
      error: error instanceof Error ? error.message : String(error),
      source,
      asOf: report.as_of,
    });
  }
}

async function ensureCycle(
  repo: BillingRepository,
  subscriptionId: string,
  billingAt: string,
  periodStart: string,
  periodEnd: string,
): Promise<SubscriptionCycle> {
  const existing = await repo.findCycleBySubscriptionAndBillingAt(subscriptionId, billingAt);
  if (existing) return existing;
  return repo.createCycle({
    subscription_id: subscriptionId,
    billing_at: billingAt,
    period_start: periodStart,
    period_end: periodEnd,
  });
}

async function prefetchProductsForAddons(
  repo: BillingRepository,
  addonProductIds: string[],
): Promise<Map<string, Product>> {
  const map = new Map<string, Product>();
  for (const id of addonProductIds) {
    if (map.has(id)) continue;
    const p = await repo.getProduct(id);
    if (p) map.set(id, p);
  }
  return map;
}

/**
 * 單一訂閱的開單流程（可獨立測試 / 手動重跑）。
 *
 * 1. 到期檢查（next_billing_at 落在 asOf 當日或之前，UTC）
 * 2. 取得或建立 cycle（pending）
 * 3. 防重：同 cycle 已有 order → skip
 * 4. pending → confirmed（billing job）
 * 5. 組 line items（plan + subscription_addons）
 * 6. 金額：subtotal − credit（clamp ≥ 0）
 * 7. 建立 order + order_items（由 repository 實作）
 * 8. cycle → billed、推進 next_billing_at
 */
export async function processSubscriptionForBilling(
  subscriptionId: string,
  asOf: Date,
  repo: BillingRepository,
  options: { dryRun?: boolean } = {},
): Promise<SubscriptionBillingResult> {
  const dryRun = options.dryRun === true;

  try {
    const ctx = await repo.getSubscriptionBillingContext(subscriptionId);
    if (!ctx) {
      return result(subscriptionId, "skipped_no_plan", { message: "Missing subscription or plan" });
    }

    if (ctx.subscription.status !== "active") {
      return result(subscriptionId, "skipped_inactive");
    }

    const billingAt = ctx.subscription.next_billing_at;
    if (!isSubscriptionBillingDue(billingAt, asOf)) {
      return result(subscriptionId, "skipped_not_due");
    }

    let cycle = await ensureCycle(
      repo,
      subscriptionId,
      billingAt,
      ctx.subscription.current_period_start,
      ctx.subscription.current_period_end,
    );

    if (cycle.status === "billed" || cycle.status === "skipped") {
      return result(subscriptionId, "skipped_cycle_billed", { cycle_id: cycle.id });
    }

    if (await repo.orderExistsForCycle(cycle.id)) {
      return result(subscriptionId, "skipped_duplicate_order", {
        cycle_id: cycle.id,
        message: "Order already exists for this billing cycle",
      });
    }

    await repo.confirmCycleFromBillingJob(cycle.id);
    const refreshed = await repo.getCycleById(cycle.id);
    if (!refreshed) {
      return result(subscriptionId, "error", { message: "Cycle missing after confirm" });
    }
    cycle = refreshed;

    if (cycle.status === "pending") {
      return result(subscriptionId, "error", {
        cycle_id: cycle.id,
        message: "Cycle still pending after billing-job confirm",
      });
    }

    const addons = await repo.listAddonsForCycle(cycle.id);
    const productById = await prefetchProductsForAddons(
      repo,
      addons.map((a) => a.product_id),
    );
    const lines = buildOrderLineSnapshots(ctx.plan, addons, (id) => productById.get(id));

    const subtotal = sumLineTotals(lines);
    const balance = await repo.getCreditBalanceCents(ctx.user_id);
    const addonPrepaid = sumAddonCreditUsedCents(addons);
    const planRequested = creditRequestedFromCycleMetadata(cycle.metadata);
    const planCreditApplied = computePlanCreditAppliedAtBilling(
      balance,
      subtotal,
      addonPrepaid,
      planRequested,
    );
    const creditApplied = addonPrepaid + planCreditApplied;
    const total = computeOrderTotalCents(subtotal, creditApplied);
    const delivery = readDeliveryMetadata(ctx.subscription.metadata);
    const isCvsPickup = delivery.type === "cvs_pickup";
    const shippingCarrier = isCvsPickup ? "ecpay_cvs" : null;
    const shippingMethod = isCvsPickup
      ? delivery.cvs_subtype?.toLowerCase() ?? "cvs_pickup"
      : "home_delivery";

    if (dryRun) {
      return result(subscriptionId, "dry_run_preview", {
        cycle_id: cycle.id,
        message: `total=${total} subtotal=${subtotal} credit=${creditApplied} lines=${lines.length}`,
      });
    }

    const order = await repo.createOrderWithItems({
      subscription_cycle_id: cycle.id,
      user_id: ctx.user_id,
      recipient_name: null,
      recipient_phone: null,
      recipient_email: null,
      shipping_carrier: shippingCarrier,
      shipping_method: shippingMethod,
      shipping_address: isCvsPickup ? null : delivery.address ?? null,
      cvs_store_id: delivery.cvs_store_id ?? null,
      cvs_store_name: delivery.cvs_store_name ?? null,
      cvs_store_address: delivery.cvs_store_address ?? null,
      lines,
      subtotal_cents: subtotal,
      credit_applied_cents: creditApplied,
      total_cents: total,
      currency: ctx.plan.currency,
      subscription_id: subscriptionId,
      billing_period_start: cycle.period_start,
      billing_period_end: cycle.period_end,
    });

    try {
      await notifyOrderCreatedEmail({
        userId: ctx.user_id,
        order,
        lines,
      });
    } catch (notificationError) {
      console.error("[billing] order email failed", {
        subscriptionId,
        orderId: order.id,
        error: notificationError instanceof Error ? notificationError.message : String(notificationError),
      });
    }

    if (planCreditApplied > 0) {
      await repo.applyCreditDeduction(ctx.user_id, planCreditApplied);
    }

    await repo.markCycleBilled(cycle.id);
    await repo.advanceSubscriptionBilling({
      subscription_id: subscriptionId,
      billing_interval: ctx.plan.billing_interval,
      current_period_end: ctx.subscription.current_period_end,
    });

    return result(subscriptionId, "billed", {
      order_id: order.id,
      order_total_cents: total,
      cycle_id: cycle.id,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return result(subscriptionId, "error", { message });
  }
}

export async function billSubscriptionImmediatelyIfFirstOrder(
  subscriptionId: string,
  repo: BillingRepository = getBillingRepository(),
): Promise<SubscriptionBillingResult | null> {
  if (await repo.subscriptionHasAnyOrder(subscriptionId)) {
    console.info("[billing][first-order] skipped existing order", {
      at: new Date().toISOString(),
      subscriptionId,
    });
    return null;
  }
  console.info("[billing][first-order] start", {
    at: new Date().toISOString(),
    subscriptionId,
  });
  const result = await processSubscriptionForBilling(subscriptionId, new Date(), repo);
  console.info("[billing][first-order] completed", {
    at: new Date().toISOString(),
    subscriptionId,
    outcome: result.outcome,
    orderId: result.order_id,
    message: result.message,
  });
  return result;
}

/**
 * 每日排程：處理所有「已到期」的 active subscriptions。
 */
export async function runBillingJob(options: {
  asOf?: Date;
  dryRun?: boolean;
  repo?: BillingRepository;
  source?: "cron" | "admin_manual";
} = {}): Promise<BillingJobReport> {
  const asOf = options.asOf ?? new Date();
  const dryRun = options.dryRun === true;
  const repo = options.repo ?? getBillingRepository();
  const source = options.source ?? "admin_manual";

  const active = await repo.listActiveSubscriptions();
  const dueIds = active
    .filter((s) => isSubscriptionBillingDue(s.next_billing_at, asOf))
    .map((s) => s.id)
    .sort();

  const results: SubscriptionBillingResult[] = [];
  for (const id of dueIds) {
    results.push(await processSubscriptionForBilling(id, asOf, repo, { dryRun }));
  }

  const report = {
    as_of: asOf.toISOString(),
    dry_run: dryRun,
    processed_subscription_ids: dueIds,
    results,
  };
  await recordBillingJobRun(report, source);
  return report;
}
