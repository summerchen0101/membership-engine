import { addonUnitPriceCents } from "@/lib/product-pricing";
import { billSubscriptionImmediatelyIfFirstOrder } from "@/services/billing.service";
import { sbListAddonProducts } from "@/lib/supabase/sb-catalog";
import {
  sbEnsureCycleForNextBilling,
  sbGetSubscriptionDetail,
} from "@/lib/supabase/sb-subscriptions";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { mergeOrderSubscriberInfoMetadata } from "@/lib/order-metadata";
import { nowIso } from "@/lib/time";
import type { GetSubscriptionConfirmPayload, PostSubscriptionConfirmBody } from "@/types/api";
import type { Product } from "@/types/database";

export async function sbGetSubscriptionConfirmPayload(
  subscriptionId: string,
): Promise<GetSubscriptionConfirmPayload> {
  const detail = await sbGetSubscriptionDetail(subscriptionId);
  if (!detail) throw new Error("SUBSCRIPTION_NOT_FOUND");

  const cycle = await sbEnsureCycleForNextBilling(subscriptionId);
  const balance = detail.credits?.balance_cents ?? 0;
  const addon_products = await sbListAddonProducts();

  const supabase = createServiceRoleClient();
  const { data: addonRows } = await supabase
    .from("subscription_addons")
    .select("*")
    .eq("subscription_cycle_id", cycle.id);
  const { data: existingOrderRow, error: orderErr } = await supabase
    .from("orders")
    .select("id,total_cents,payment_status")
    .eq("subscription_cycle_id", cycle.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (orderErr) throw new Error(orderErr.message);
  const { data: latestSubscriptionOrderRow, error: latestOrderErr } = await supabase
    .from("orders")
    .select("id,total_cents,payment_status")
    .eq("subscription_id", subscriptionId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestOrderErr) throw new Error(latestOrderErr.message);
  const preferredOrderRow = existingOrderRow ?? latestSubscriptionOrderRow;
  const existing_addons = (addonRows ?? []).map((a) => {
    const x = a as Record<string, unknown>;
    return {
      product_id: x.product_id as string,
      quantity: x.quantity as number,
      credit_used_cents: (x.credit_used_cents as number) ?? 0,
    };
  });

  const userId = (detail.subscription as { user_id?: string }).user_id;
  let userDisplayName: string | null = null;
  let userPhone: string | null = null;
  let userEmail: string | null = null;
  if (userId) {
    const { data: userRow } = await supabase
      .from("users")
      .select("display_name, phone, email")
      .eq("id", userId)
      .maybeSingle();
    userDisplayName = (userRow?.display_name as string | null) ?? null;
    userPhone = (userRow?.phone as string | null) ?? null;
    userEmail = (userRow?.email as string | null) ?? null;
  }

  return {
    subscription: detail.subscription,
    plan: detail.plan,
    cycle_date: cycle.billing_at,
    cycle,
    order_id: (preferredOrderRow?.id as string | undefined) ?? undefined,
    payment_required:
      typeof preferredOrderRow?.total_cents === "number"
        ? preferredOrderRow.total_cents > 0 &&
          String(preferredOrderRow.payment_status ?? "unpaid") !== "paid"
        : undefined,
    available_credit_cents: balance,
    addon_products,
    existing_addons,
    user_display_name: userDisplayName,
    user_phone: userPhone,
    user_email: userEmail,
  };
}

export async function sbSubmitSubscriptionConfirm(
  body: PostSubscriptionConfirmBody,
): Promise<{ cycle_id: string; status: "confirmed"; order_id?: string; payment_required?: boolean }> {
  const supabase = createServiceRoleClient();

  const { data: sub, error: sErr } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("id", body.subscription_id)
    .maybeSingle();
  if (sErr) throw new Error(sErr.message);
  if (!sub) throw new Error("SUBSCRIPTION_NOT_FOUND");

  const { data: cycle, error: cErr } = await supabase
    .from("subscription_cycles")
    .select("*")
    .eq("id", body.cycle_id)
    .maybeSingle();
  if (cErr) throw new Error(cErr.message);
  if (!cycle) throw new Error("CYCLE_NOT_FOUND");
  if ((cycle as { subscription_id: string }).subscription_id !== body.subscription_id) {
    throw new Error("CYCLE_WRONG_SUBSCRIPTION");
  }
  if ((cycle as { status: string }).status !== "pending") throw new Error("CYCLE_NOT_PENDING");

  const seen = new Set<string>();
  for (const line of body.addons) {
    if (seen.has(line.product_id)) throw new Error("DUPLICATE_ADDON_PRODUCT");
    seen.add(line.product_id);
  }

  const userId = (sub as { user_id: string }).user_id;
  const { data: creditRow } = await supabase.from("user_credits").select("*").eq("user_id", userId).maybeSingle();
  const balance = (creditRow?.balance_cents as number) ?? 0;

  let totalCreditRequested = 0;
  const normalized: {
    product_id: string;
    quantity: number;
    credit_used_cents: number;
    unit_price_cents: number;
    currency: string;
  }[] = [];

  for (const line of body.addons) {
    const q = Math.max(0, Math.floor(line.quantity ?? 0));
    const credit = Math.max(0, Math.floor(line.credit_used_cents ?? line.credit_used ?? 0));
    if (q === 0) {
      if (credit > 0) throw new Error("CREDIT_WITHOUT_QUANTITY");
      continue;
    }
    const { data: prod } = await supabase
      .from("products")
      .select("*, product_categories (is_active)")
      .eq("id", line.product_id)
      .maybeSingle();
    if (!prod) throw new Error("PRODUCT_NOT_ALLOWED");
    const p = prod as Product & {
      product_categories?: { is_active?: boolean } | null;
      active?: boolean;
      is_addon_allowed?: boolean;
      category_id?: string | null;
    };
    if (!p.active || !p.is_addon_allowed) throw new Error("PRODUCT_NOT_ALLOWED");
    const cat = p.product_categories;
    if (p.category_id && (!cat || cat.is_active === false)) throw new Error("PRODUCT_NOT_ALLOWED");

    const unit = addonUnitPriceCents(p);
    const lineTotal = unit * q;
    if (credit > lineTotal) throw new Error("CREDIT_EXCEEDS_LINE");
    totalCreditRequested += credit;
    normalized.push({
      product_id: line.product_id,
      quantity: q,
      credit_used_cents: credit,
      unit_price_cents: unit,
      currency: p.currency ?? "TWD",
    });
  }

  if (totalCreditRequested > balance) throw new Error("CREDIT_EXCEEDS_BALANCE");

  await supabase.from("subscription_addons").delete().eq("subscription_cycle_id", body.cycle_id);

  const t = nowIso();
  const subId = body.subscription_id;
  for (const row of normalized) {
    const { error: insErr } = await supabase.from("subscription_addons").insert({
      subscription_cycle_id: body.cycle_id,
      subscription_id: subId,
      product_id: row.product_id,
      quantity: row.quantity,
      unit_price_cents: row.unit_price_cents,
      credit_used_cents: row.credit_used_cents,
      currency: row.currency,
      created_at: t,
      updated_at: t,
    });
    if (insErr) throw new Error(insErr.message);
  }

  if (totalCreditRequested > 0 && creditRow) {
    const nextBal = Math.max(0, balance - totalCreditRequested);
    const { error: balErr } = await supabase
      .from("user_credits")
      .update({ balance_cents: nextBal, updated_at: t })
      .eq("user_id", userId);
    if (balErr) throw new Error(balErr.message);
  }

  const meta = { ...((cycle as { metadata?: Record<string, unknown> }).metadata ?? {}) };
  meta.confirmation = { source: "user" as const, resolved_at: t };
  meta.addon_credit_committed_cents = totalCreditRequested;

  const { error: cyErr } = await supabase
    .from("subscription_cycles")
    .update({
      status: "confirmed",
      user_action_at: t,
      metadata: meta,
      updated_at: t,
    })
    .eq("id", body.cycle_id);
  if (cyErr) throw new Error(cyErr.message);

  console.info("[subscription-confirm] submitting first-order billing", {
    at: new Date().toISOString(),
    subscriptionId: body.subscription_id,
    cycleId: body.cycle_id,
  });
  const firstOrderResult = await billSubscriptionImmediatelyIfFirstOrder(body.subscription_id);
  console.info("[subscription-confirm] first-order billing result", {
    at: new Date().toISOString(),
    subscriptionId: body.subscription_id,
    cycleId: body.cycle_id,
    outcome: firstOrderResult?.outcome ?? null,
    orderId: firstOrderResult?.order_id ?? null,
    message: firstOrderResult?.message ?? null,
  });
  if (firstOrderResult && firstOrderResult.outcome !== "billed" && firstOrderResult.outcome !== "skipped_duplicate_order") {
    throw new Error(firstOrderResult.message ?? `FIRST_ORDER_BILLING_${firstOrderResult.outcome}`);
  }

  // 儲存訂閱人 & 收件人資訊到 order
  if (firstOrderResult?.order_id && (body.subscriber_name || body.subscriber_phone || body.recipient_name || body.recipient_phone)) {
    const orderId = firstOrderResult.order_id;
    const { data: existingOrder } = await supabase
      .from("orders")
      .select("metadata, recipient_name, recipient_phone")
      .eq("id", orderId)
      .maybeSingle();

    const existingMeta = ((existingOrder as { metadata?: Record<string, unknown> | null } | null)?.metadata ?? {}) as Record<string, unknown>;
    const { data: subUserRow } = await supabase
      .from("users")
      .select("email")
      .eq("id", userId)
      .maybeSingle();
    const userEmail = (subUserRow?.email as string | null)?.trim() || "";

    const subscriberInfo: Record<string, string> = {};
    if (body.subscriber_name) subscriberInfo.name = body.subscriber_name;
    if (body.subscriber_phone) subscriberInfo.phone = body.subscriber_phone;
    if (userEmail) subscriberInfo.email = userEmail;

    const orderUpdate: Record<string, unknown> = {
      metadata: mergeOrderSubscriberInfoMetadata(
        { metadata: existingMeta } as { metadata: Record<string, unknown> },
        subscriberInfo,
      ),
      updated_at: t,
    };
    // 收件人：以本頁（Step2）送出為準，覆寫開單時從 users 帶入的訂閱人預設值，綠界 selection 才會帶到「收件人」。
    if (body.recipient_name) orderUpdate.recipient_name = body.recipient_name;
    if (body.recipient_phone) orderUpdate.recipient_phone = body.recipient_phone;

    await supabase.from("orders").update(orderUpdate).eq("id", orderId);
  }

  return {
    cycle_id: body.cycle_id,
    status: "confirmed",
    order_id: firstOrderResult?.order_id,
    payment_required:
      typeof firstOrderResult?.order_total_cents === "number" ? firstOrderResult.order_total_cents > 0 : undefined,
  };
}
