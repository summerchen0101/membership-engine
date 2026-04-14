import { mapOrderRow, mapUserRow } from "@/lib/supabase/mappers";
import { sbListAdminProducts, sbUpdateProduct } from "@/lib/supabase/sb-catalog";
import { sbListAdminSubscriptionPlans } from "@/lib/supabase/sb-plans";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { addMonths } from "@/lib/time";
import { nowIso } from "@/lib/time";
import type {
  AdminBillingJobRun,
  AdminMemberRow,
  AdminCreditAdjustmentRow,
  AdminCreditRow,
  AdminOrderDetail,
  AdminOrderRow,
  AdminPlanRow,
  AdminShipmentRow,
  AdminSubscriptionDetail,
  AdminSubscriptionRow,
} from "@/types/admin";
import type { Order, UserCredit, UserCreditAdjustment } from "@/types/database";
import { getOrderLineSnapshots } from "@/types/database";

function startOfTaipeiDayIso(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return new Date(`${year}-${month}-${day}T00:00:00+08:00`).toISOString();
}

function mapBillingJobRunRow(row: Record<string, unknown>): AdminBillingJobRun {
  return {
    id: row.id as string,
    source: (row.source as string) ?? "unknown",
    dry_run: (row.dry_run as boolean) ?? false,
    started_at: row.started_at as string,
    finished_at: row.finished_at as string,
    status: (row.status as string) ?? "completed",
    processed_count: (row.processed_count as number) ?? 0,
    billed_count: (row.billed_count as number) ?? 0,
    skipped_count: (row.skipped_count as number) ?? 0,
    error_count: (row.error_count as number) ?? 0,
    summary: (row.summary as string | null) ?? null,
  };
}

export async function sbAdminListSubscriptions(): Promise<AdminSubscriptionRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id, user_id, plan_id, status, created_at, next_billing_at, users (display_name, email), subscription_plans (name, billing_interval)")
    .order("next_billing_at", { ascending: false });
  if (error) throw new Error(error.message);
  const subs = (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    const p = r.subscription_plans as { name?: string; billing_interval?: "month" | "year" } | null;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      user_name: u?.display_name ?? u?.email ?? "—",
      user_email: u?.email ?? null,
      plan_name: p?.name ?? "—",
      plan_id: r.plan_id as string,
      status: r.status as AdminSubscriptionRow["status"],
      started_at: r.created_at as string,
      current_billing_at: r.next_billing_at as string,
      next_billing_at: r.next_billing_at as string,
      addon_summary: "—",
      billing_interval: p?.billing_interval ?? "month",
    };
  });
  const subIds = subs.map((s) => s.id);
  const { data: cycles } = await supabase
    .from("subscription_cycles")
    .select("id, subscription_id, billing_at")
    .in("subscription_id", subIds);
  const { data: addons } = await supabase
    .from("subscription_addons")
    .select("subscription_cycle_id, products (name)")
    .in("subscription_id", subIds);

  // Fetch the latest paid order per subscription to derive email status
  const { data: orders } = await supabase
    .from("orders")
    .select("id, subscription_id, payment_status, metadata, paid_at")
    .in("subscription_id", subIds)
    .order("paid_at", { ascending: false });

  // Build map: subscriptionId → latest paid order
  const latestPaidOrderBySub = new Map<string, { id: string; metadata: Record<string, unknown> | null }>();
  for (const o of orders ?? []) {
    const subId = o.subscription_id as string | null;
    if (!subId) continue;
    const payStatus = o.payment_status as string;
    if (payStatus !== "paid") continue;
    if (!latestPaidOrderBySub.has(subId)) {
      latestPaidOrderBySub.set(subId, {
        id: o.id as string,
        metadata: (o.metadata as Record<string, unknown> | null) ?? null,
      });
    }
  }

  const latestCycleBySub = new Map<string, { id: string; billing_at: string }>();
  for (const c of cycles ?? []) {
    const current = latestCycleBySub.get(c.subscription_id as string);
    if (!current || (current.billing_at as string) < (c.billing_at as string)) {
      latestCycleBySub.set(c.subscription_id as string, { id: c.id as string, billing_at: c.billing_at as string });
    }
  }

  return subs.map((s) => {
    const latest = latestCycleBySub.get(s.id);
    const names = (addons ?? [])
      .filter((a) => (a.subscription_cycle_id as string) === latest?.id)
      .map((a) => {
        const p = a.products as { name?: string } | { name?: string }[] | null;
        return Array.isArray(p) ? p[0]?.name : p?.name;
      })
      .filter((x): x is string => Boolean(x));

    const paidOrder = latestPaidOrderBySub.get(s.id);
    const ecpayMeta = paidOrder?.metadata?.ecpay as Record<string, unknown> | undefined;
    const emailSentAt = typeof ecpayMeta?.order_email_sent_at === "string" ? ecpayMeta.order_email_sent_at : null;
    const emailStatus: import("@/types/admin").SubscriptionEmailStatus =
      paidOrder === undefined ? "unknown" :
      emailSentAt ? "sent" : "not_sent";

    return {
      ...s,
      next_billing_at: addMonths(s.current_billing_at, s.billing_interval === "year" ? 12 : 1),
      addon_summary: names.length === 0 ? "—" : `${names.slice(0, 2).join("、")}${names.length > 2 ? `… +${names.length - 2}` : ""}`,
      latest_order_id: paidOrder?.id ?? null,
      email_status: emailStatus,
      email_sent_at: emailSentAt,
    };
  });
}

export async function sbAdminUpdateSubscription(
  id: string,
  patch: { plan_id?: string; status?: "active" | "paused" | "cancelled"; next_billing_at?: string },
): Promise<boolean> {
  const supabase = createServiceRoleClient();
  const updates: Record<string, unknown> = { updated_at: nowIso() };
  if (patch.plan_id !== undefined) updates.plan_id = patch.plan_id;
  if (patch.status !== undefined) updates.status = patch.status;
  if (patch.next_billing_at !== undefined) {
    updates.next_billing_at = patch.next_billing_at;
    updates.current_period_end = patch.next_billing_at;
  }
  const { data, error } = await supabase.from("subscriptions").update(updates).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

export async function sbAdminGetSubscription(id: string): Promise<AdminSubscriptionDetail | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select(
      "id, user_id, plan_id, status, created_at, next_billing_at, users (display_name, email, phone, address, user_credits (balance_cents)), subscription_plans (name, billing_interval)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const r = data as Record<string, unknown>;
  const u = r.users as
    | {
        display_name?: string | null;
        email?: string | null;
        phone?: string | null;
        address?: string | null;
        user_credits?: { balance_cents?: number }[] | { balance_cents?: number } | null;
      }
    | null;
  const p = r.subscription_plans as { name?: string; billing_interval?: "month" | "year" } | null;
  const creditRaw = u?.user_credits;
  const credit = (Array.isArray(creditRaw) ? creditRaw[0] : creditRaw) as { balance_cents?: number } | null | undefined;

  const { data: cycles } = await supabase
    .from("subscription_cycles")
    .select("id, billing_at")
    .eq("subscription_id", id)
    .order("billing_at", { ascending: false })
    .limit(1);
  const latestCycle = cycles?.[0] as { id?: string; billing_at?: string } | undefined;

  const { data: addons } = latestCycle?.id
    ? await supabase
        .from("subscription_addons")
        .select("products (name)")
        .eq("subscription_cycle_id", latestCycle.id)
    : { data: [] as Record<string, unknown>[] | null };
  const addonItems = (addons ?? [])
    .map((addon) => {
      const product = addon.products as { name?: string } | { name?: string }[] | null;
      return Array.isArray(product) ? product[0]?.name : product?.name;
    })
    .filter((value): value is string => Boolean(value));

  const currentBillingAt = latestCycle?.billing_at ?? (r.next_billing_at as string);

  // Fetch latest paid order to derive email status
  const { data: orderRows } = await supabase
    .from("orders")
    .select("id, payment_status, metadata, paid_at")
    .eq("subscription_id", id)
    .eq("payment_status", "paid")
    .order("paid_at", { ascending: false })
    .limit(1);
  const latestPaidOrder = orderRows?.[0] as { id?: string; metadata?: Record<string, unknown> | null } | undefined;
  const ecpayMeta = latestPaidOrder?.metadata?.ecpay as Record<string, unknown> | undefined;
  const emailSentAt = typeof ecpayMeta?.order_email_sent_at === "string" ? ecpayMeta.order_email_sent_at : null;
  const emailStatus: import("@/types/admin").SubscriptionEmailStatus =
    latestPaidOrder === undefined ? "unknown" :
    emailSentAt ? "sent" : "not_sent";

  return {
    id: r.id as string,
    user_id: r.user_id as string,
    user_name: u?.display_name ?? u?.email ?? "—",
    user_email: u?.email ?? null,
    user_phone: u?.phone ?? null,
    user_address: u?.address ?? null,
    user_credit_balance_cents: credit?.balance_cents ?? 0,
    plan_name: p?.name ?? "—",
    plan_id: r.plan_id as string,
    status: r.status as AdminSubscriptionRow["status"],
    started_at: r.created_at as string,
    current_billing_at: currentBillingAt,
    next_billing_at: addMonths(currentBillingAt, p?.billing_interval === "year" ? 12 : 1),
    addon_summary:
      addonItems.length === 0 ? "—" : `${addonItems.slice(0, 2).join("、")}${addonItems.length > 2 ? `… +${addonItems.length - 2}` : ""}`,
    addon_items: addonItems,
    latest_order_id: latestPaidOrder?.id ?? null,
    email_status: emailStatus,
    email_sent_at: emailSentAt,
  };
}

export async function sbAdminListMembers(): Promise<AdminMemberRow[]> {
  const supabase = createServiceRoleClient();
  const { data: users, error } = await supabase
    .from("users")
    .select("id, display_name, email, phone, address, user_credits (balance_cents), subscriptions (id, status, created_at)")
    .order("display_name");
  if (error) throw new Error(error.message);
  return (users ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const credits = (Array.isArray(r.user_credits) ? r.user_credits[0] : r.user_credits) as { balance_cents?: number } | null;
    const subs = (r.subscriptions as { id?: string; status?: string; created_at?: string }[] | null) ?? [];
    return {
      id: r.id as string,
      display_name: (r.display_name as string | null) ?? "—",
      email: (r.email as string | null) ?? null,
      phone: (r.phone as string | null) ?? null,
      address: (r.address as string | null) ?? null,
      credit_balance_cents: credits?.balance_cents ?? 0,
      subscription_count: subs.length,
      active_subscription_count: subs.filter((s) => s.status === "active").length,
      last_subscription_at: subs.sort((a, b) => (a.created_at ?? "") < (b.created_at ?? "") ? 1 : -1)[0]?.created_at ?? null,
    };
  });
}

export async function sbAdminUpdateMember(
  id: string,
  patch: { display_name?: string | null; email?: string | null; phone?: string | null; address?: string | null },
): Promise<boolean> {
  const supabase = createServiceRoleClient();
  const updates: Record<string, unknown> = { updated_at: nowIso() };
  if (patch.display_name !== undefined) updates.display_name = patch.display_name;
  if (patch.email !== undefined) updates.email = patch.email;
  if (patch.phone !== undefined) updates.phone = patch.phone;
  if (patch.address !== undefined) updates.address = patch.address;
  const { data, error } = await supabase.from("users").update(updates).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

export async function sbAdminListOrders(): Promise<AdminOrderRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, total_cents, currency, status, order_status, payment_status, fulfillment_status, created_at, shipped_at, paid_at, tracking_number, shipping_carrier, shipping_method, shipment_no, users (display_name, email)",
    )
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    return {
      id: r.id as string,
      user_display: u?.display_name ?? u?.email ?? (r.user_id as string)?.slice(0, 8) ?? "—",
      total_cents: r.total_cents as number,
      currency: r.currency as string,
      status: r.status as AdminOrderRow["status"],
      order_status: (r.order_status as AdminOrderRow["order_status"]) ?? "pending_payment",
      payment_status: (r.payment_status as AdminOrderRow["payment_status"]) ?? "unpaid",
      fulfillment_status: (r.fulfillment_status as AdminOrderRow["fulfillment_status"]) ?? "unfulfilled",
      created_at: r.created_at as string,
      shipped_at: (r.shipped_at as string | null) ?? null,
      paid_at: (r.paid_at as string | null) ?? null,
      shipping_carrier: (r.shipping_carrier as string | null) ?? null,
      shipping_method: (r.shipping_method as string | null) ?? null,
      shipment_no: (r.shipment_no as string | null) ?? null,
      tracking_number: (r.tracking_number as string | null) ?? null,
    };
  });
}

export async function sbAdminListPlans(): Promise<AdminPlanRow[]> {
  const plans = await sbListAdminSubscriptionPlans();
  return plans.map((plan) => ({
    id: plan.id,
    slug: plan.slug,
    name: plan.name,
    price_cents: plan.price_cents,
    currency: plan.currency,
    billing_interval: plan.billing_interval,
    active: plan.active,
  }));
}

export async function sbAdminGetOrder(id: string): Promise<AdminOrderDetail | null> {
  const supabase = createServiceRoleClient();
  const { data: order, error } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) return null;

  const o = mapOrderRow(order as Record<string, unknown>);
  const { data: userRow } = await supabase.from("users").select("*").eq("id", o.user_id).maybeSingle();
  if (!userRow) return null;
  const user = mapUserRow(userRow as Record<string, unknown>);
  const lines = getOrderLineSnapshots(o);
  const addon_lines = lines.filter((l) => l.kind === "addon");
  const base: AdminOrderRow = {
    id: o.id,
    user_display: user.display_name ?? user.email ?? o.user_id.slice(0, 8),
    total_cents: o.total_cents,
    currency: o.currency,
    status: o.status,
    order_status: o.order_status,
    payment_status: o.payment_status,
    fulfillment_status: o.fulfillment_status,
    created_at: o.created_at,
    shipped_at: o.shipped_at,
    paid_at: o.paid_at,
    shipping_carrier: o.shipping_carrier,
    shipping_method: o.shipping_method,
    shipment_no: o.shipment_no,
    tracking_number: o.tracking_number,
  };
  return {
    ...base,
    user: {
      id: user.id,
      display_name: user.display_name,
      email: user.email,
      phone: user.phone ?? null,
      address: user.address ?? null,
    },
    subtotal_cents: o.subtotal_cents,
    credit_applied_cents: o.credit_applied_cents,
    payment_amount_cents: o.payment_amount_cents,
    refunded_amount_cents: o.refunded_amount_cents,
    payment_method: o.payment_method,
    payment_provider: o.payment_provider,
    merchant_trade_no: o.merchant_trade_no,
    provider_trade_no: o.provider_trade_no,
    payment_requested_at: o.payment_requested_at,
    payment_failed_at: o.payment_failed_at,
    payment_failure_reason: o.payment_failure_reason,
    refunded_at: o.refunded_at,
    shipping_carrier: o.shipping_carrier,
    shipping_method: o.shipping_method,
    shipment_no: o.shipment_no,
    delivered_at: o.delivered_at,
    return_requested_at: o.return_requested_at,
    returned_at: o.returned_at,
    recipient_name: o.recipient_name,
    recipient_phone: o.recipient_phone,
    recipient_email: o.recipient_email,
    shipping_address: o.shipping_address,
    cvs_store_id: o.cvs_store_id,
    cvs_store_name: o.cvs_store_name,
    cvs_store_address: o.cvs_store_address,
    provider_callback_at: o.provider_callback_at,
    provider_callback_status: o.provider_callback_status,
    payment_attempt_count: o.payment_attempt_count,
    last_payment_attempt_at: o.last_payment_attempt_at,
    billing_period_start: o.billing_period_start,
    billing_period_end: o.billing_period_end,
    metadata: o.metadata ?? {},
    lines,
    addon_lines,
  };
}

export async function sbAdminListPendingShipments(): Promise<AdminShipmentRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, total_cents, currency, status, order_status, payment_status, fulfillment_status, created_at, shipped_at, paid_at, shipping_carrier, shipping_method, shipment_no, tracking_number, users (display_name, email)")
    .is("shipped_at", null)
    .eq("payment_status", "paid")
    .in("fulfillment_status", ["unfulfilled", "packing"])
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    return {
      id: r.id as string,
      user_display: u?.display_name ?? u?.email ?? "—",
      total_cents: r.total_cents as number,
      currency: r.currency as string,
      status: r.status as AdminShipmentRow["status"],
      order_status: (r.order_status as AdminShipmentRow["order_status"]) ?? "processing",
      payment_status: (r.payment_status as AdminShipmentRow["payment_status"]) ?? "paid",
      fulfillment_status: (r.fulfillment_status as AdminShipmentRow["fulfillment_status"]) ?? "unfulfilled",
      created_at: r.created_at as string,
      shipped_at: (r.shipped_at as string | null) ?? null,
      paid_at: (r.paid_at as string | null) ?? null,
      shipping_carrier: (r.shipping_carrier as string | null) ?? null,
      shipping_method: (r.shipping_method as string | null) ?? null,
      shipment_no: (r.shipment_no as string | null) ?? null,
      tracking_number: (r.tracking_number as string | null) ?? null,
    };
  });
}

export async function sbAdminUpdateShipment(
  orderId: string,
  patch: {
    tracking_number?: string | null;
    shipping_carrier?: string | null;
    shipping_method?: string | null;
    shipment_no?: string | null;
    cvs_store_id?: string | null;
    cvs_store_name?: string | null;
    cvs_store_address?: string | null;
    mark_shipped?: boolean;
    metadata?: Record<string, unknown>;
  },
): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data: existing } = await supabase
    .from("orders")
    .select("shipped_at, metadata, fulfillment_status, order_status")
    .eq("id", orderId)
    .maybeSingle();
  if (!existing) return null;
  const markShipped = patch.mark_shipped !== false;
  if (markShipped && existing.shipped_at != null) return null;

  const t = nowIso();
  const baseUpdate: Record<string, unknown> = {
    tracking_number: patch.tracking_number?.trim() || null,
    shipping_carrier: patch.shipping_carrier ?? null,
    shipping_method: patch.shipping_method ?? null,
    shipment_no: patch.shipment_no ?? null,
    cvs_store_id: patch.cvs_store_id?.trim() || null,
    cvs_store_name: patch.cvs_store_name?.trim() || null,
    cvs_store_address: patch.cvs_store_address?.trim() || null,
    updated_at: t,
  };
  if (markShipped) {
    baseUpdate.shipped_at = t;
    baseUpdate.status = "fulfilled";
    baseUpdate.order_status = "completed";
    baseUpdate.fulfillment_status = "shipped";
  } else if ((existing.fulfillment_status as string | null) === "unfulfilled") {
    baseUpdate.fulfillment_status = "packing";
    if ((existing.order_status as string | null) === "paid") {
      baseUpdate.order_status = "processing";
    }
  }
  if (patch.metadata) {
    baseUpdate.metadata = {
      ...(((existing.metadata as Record<string, unknown> | null) ?? {})),
      logistics: patch.metadata,
    };
  }
  const { data, error } = await supabase
    .from("orders")
    .update(baseUpdate)
    .eq("id", orderId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapOrderRow(data as Record<string, unknown>);
}

export async function sbAdminListCredits(): Promise<AdminCreditRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("users")
    .select("id, display_name, email, updated_at, user_credits (balance_cents, updated_at)")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const creditRaw = r.user_credits;
    const credit = (Array.isArray(creditRaw) ? creditRaw[0] : creditRaw) as
      | { balance_cents?: number; updated_at?: string | null }
      | null
      | undefined;
    return {
      user_id: r.id as string,
      user_display: (r.display_name as string | null) ?? (r.email as string | null) ?? "—",
      user_email: (r.email as string | null) ?? null,
      balance_cents: credit?.balance_cents ?? 0,
      updated_at: credit?.updated_at ?? (r.updated_at as string),
    };
  });
}

export async function sbAdminListRecentCreditAdjustments(): Promise<AdminCreditAdjustmentRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("user_credit_adjustments")
    .select("id, user_id, delta_cents, reason, created_at, users (display_name, email)")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    return {
      id: r.id as string,
      user_id: r.user_id as string,
      user_display: u?.display_name ?? u?.email ?? "—",
      user_email: u?.email ?? null,
      delta_cents: r.delta_cents as number,
      reason: (r.reason as string | null) ?? null,
      created_at: r.created_at as string,
    };
  });
}

export async function sbAdminGetLatestBillingJobRun(): Promise<AdminBillingJobRun | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("billing_job_runs")
    .select("id, source, dry_run, started_at, finished_at, status, processed_count, billed_count, skipped_count, error_count, summary")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapBillingJobRunRow(data as Record<string, unknown>);
}

export async function sbAdminGetLatestLiveBillingJobRunToday(): Promise<AdminBillingJobRun | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("billing_job_runs")
    .select("id, source, dry_run, started_at, finished_at, status, processed_count, billed_count, skipped_count, error_count, summary")
    .eq("dry_run", false)
    .gte("started_at", startOfTaipeiDayIso())
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapBillingJobRunRow(data as Record<string, unknown>);
}

export async function sbAdminAdjustUserCredit(input: {
  user_id: string;
  delta_cents: number;
  reason?: string | null;
}): Promise<{ credit: UserCredit; adjustment: UserCreditAdjustment }> {
  const supabase = createServiceRoleClient();
  const uid = input.user_id.trim();
  if (!uid) throw new Error("USER_NOT_FOUND");

  const delta = Math.trunc(input.delta_cents);
  if (!Number.isFinite(delta) || delta === 0) throw new Error("INVALID_CREDIT_DELTA");

  const t = nowIso();
  const { data: existingUser, error: userError } = await supabase
    .from("users")
    .select("id")
    .eq("id", uid)
    .maybeSingle();
  if (userError) throw new Error(userError.message);

  if (!existingUser) {
    const { data: authLookup, error: authLookupError } = await supabase.auth.admin.getUserById(uid);
    if (authLookupError) {
      throw new Error(`AUTH_ADMIN_LOOKUP_FAILED:${authLookupError.message}`);
    }
    if (!authLookup?.user) {
      throw new Error("USER_NOT_FOUND");
    }

    const authUser = authLookup.user;
    const displayName =
      typeof authUser.user_metadata?.display_name === "string" && authUser.user_metadata.display_name.trim()
        ? authUser.user_metadata.display_name.trim()
        : authUser.email?.trim() || "—";

    const { error: insertUserError } = await supabase.from("users").insert({
      id: authUser.id,
      email: authUser.email?.trim() || null,
      display_name: displayName,
      created_at: t,
      updated_at: t,
    });
    if (insertUserError) throw new Error(insertUserError.message);
  }

  const { data: existing, error: existingError } = await supabase
    .from("user_credits")
    .select("*")
    .eq("user_id", uid)
    .maybeSingle();
  if (existingError) throw new Error(existingError.message);

  const currentBalance = existing?.balance_cents ?? 0;
  const nextBalance = currentBalance + delta;
  if (nextBalance < 0) throw new Error("CREDIT_BALANCE_NEGATIVE");

  const { data: creditData, error: creditError } = await supabase
    .from("user_credits")
    .upsert({
      user_id: uid,
      balance_cents: nextBalance,
      updated_at: t,
    })
    .select("*")
    .single();
  if (creditError) throw new Error(creditError.message);

  const { data: adjustmentData, error: adjustmentError } = await supabase
    .from("user_credit_adjustments")
    .insert({
      user_id: uid,
      delta_cents: delta,
      reason: input.reason?.trim() || null,
      created_at: t,
    })
    .select("*")
    .single();
  if (adjustmentError) throw new Error(adjustmentError.message);

  return {
    credit: {
      user_id: creditData.user_id as string,
      balance_cents: creditData.balance_cents as number,
      updated_at: creditData.updated_at as string,
    },
    adjustment: {
      id: adjustmentData.id as string,
      user_id: adjustmentData.user_id as string,
      delta_cents: adjustmentData.delta_cents as number,
      reason: (adjustmentData.reason as string | null) ?? null,
      created_at: adjustmentData.created_at as string,
    },
  };
}

export { sbListAdminProducts as sbAdminListProducts, sbUpdateProduct as sbAdminUpdateProduct };
