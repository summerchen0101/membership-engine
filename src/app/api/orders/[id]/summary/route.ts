import { getOrderById } from "@/lib/payments";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getOrderLineSnapshots } from "@/types/database";
import { NextResponse } from "next/server";

function sanitizeSummaryError(error: unknown): { message: string; status: number } {
  const raw = error instanceof Error ? error.message : String(error);
  const normalized = raw.toLowerCase();

  if (
    normalized.includes("<!doctype html") ||
    normalized.includes("bad gateway") ||
    normalized.includes("error code 502")
  ) {
    return {
      message: "資料服務暫時忙碌，請稍後重新整理再試。",
      status: 503,
    };
  }

  return {
    message: raw,
    status: 500,
  };
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id?.trim()) {
    return NextResponse.json({ error: "order id is required" }, { status: 400 });
  }

  try {
    const order = await getOrderById(id.trim());
    if (!order) {
      return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    }
    const supabase = createServiceRoleClient();
    let recipientName = order.recipient_name;
    let recipientPhone = order.recipient_phone;
    if (!recipientName || !recipientPhone) {
      const { data: userRow } = await supabase
        .from("users")
        .select("display_name, phone")
        .eq("id", order.user_id)
        .maybeSingle();
      recipientName = recipientName ?? ((userRow?.display_name as string | null) ?? null);
      recipientPhone = recipientPhone ?? ((userRow?.phone as string | null) ?? null);
    }

    const lines = getOrderLineSnapshots(order);
    const planLine = lines.find((line) => line.kind === "subscription_plan");
    const addonLines = lines.filter((line) => line.kind === "addon");
    const logistics = (order.metadata?.logistics as Record<string, unknown> | undefined) ?? undefined;
    const ecpayV2 = (logistics?.ecpay_v2 as Record<string, unknown> | undefined) ?? undefined;
    const tempSelection = (ecpayV2?.temp_selection as Record<string, unknown> | undefined) ?? undefined;

    const subscriberInfo = (order.metadata?.subscriber_info as Record<string, string> | undefined) ?? undefined;
    let subscriberEmail = subscriberInfo?.email?.trim() || null;
    if (!subscriberEmail) {
      const { data: emailRow } = await supabase
        .from("users")
        .select("email")
        .eq("id", order.user_id)
        .maybeSingle();
      const em = (emailRow?.email as string | null)?.trim();
      subscriberEmail = em || null;
    }

    return NextResponse.json({
      id: order.id,
      currency: order.currency,
      total_cents: order.total_cents,
      payment_status: order.payment_status,
      payment_required: order.total_cents > 0 && order.payment_status !== "paid",
      subscriber_name: subscriberInfo?.name ?? null,
      subscriber_phone: subscriberInfo?.phone ?? null,
      subscriber_email: subscriberEmail,
      plan_name: planLine?.name ?? "方案",
      plan_price_cents: planLine?.line_total_cents ?? Math.max(0, order.subtotal_cents - addonLines.reduce((sum, line) => sum + line.line_total_cents, 0)),
      addons: addonLines.map((line) => ({
        name: line.name,
        quantity: line.quantity,
        subtotal: line.line_total_cents,
      })),
      credit_applied_cents: order.credit_applied_cents,
      shipping_method: order.shipping_method,
      shipping_carrier: order.shipping_carrier,
      recipient_name: recipientName,
      recipient_phone: recipientPhone,
      shipping_address: order.shipping_address,
      cvs_store_id: order.cvs_store_id,
      cvs_store_name: order.cvs_store_name,
      cvs_store_address: order.cvs_store_address,
      preferred_cvs_subtype:
        typeof tempSelection?.LogisticsSubType === "string"
          ? tempSelection.LogisticsSubType
          : order.shipping_method?.toUpperCase() ?? null,
      logistics_subtype:
        typeof tempSelection?.LogisticsSubType === "string"
          ? tempSelection.LogisticsSubType
          : order.shipping_method?.toUpperCase() ?? null,
      logistics_type:
        typeof tempSelection?.LogisticsType === "string"
          ? tempSelection.LogisticsType.toUpperCase()
          : null,
    });
  } catch (error) {
    const sanitized = sanitizeSummaryError(error);
    return NextResponse.json(
      { error: sanitized.message },
      { status: sanitized.status },
    );
  }
}
