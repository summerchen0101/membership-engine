import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getOrderById } from "@/lib/payments";
import { notifyOrderCreatedEmail } from "@/lib/notifications";
import { getOrderLineSnapshots } from "@/types/database";
import { NextResponse } from "next/server";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id?.trim()) {
    return NextResponse.json({ error: "subscription id is required" }, { status: 400 });
  }

  try {
    const supabase = createServiceRoleClient();

    // Get the latest paid order for this subscription
    const { data: orderRows, error: orderError } = await supabase
      .from("orders")
      .select("id, payment_status, metadata, paid_at")
      .eq("subscription_id", id.trim())
      .eq("payment_status", "paid")
      .order("paid_at", { ascending: false })
      .limit(1);

    if (orderError) {
      return NextResponse.json({ error: orderError.message }, { status: 500 });
    }

    const latestOrderRow = orderRows?.[0] as { id?: string } | undefined;
    if (!latestOrderRow?.id) {
      return NextResponse.json({ error: "NO_PAID_ORDER" }, { status: 404 });
    }

    const order = await getOrderById(latestOrderRow.id);
    if (!order) {
      return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    }

    // Send the email (ignoring the idempotency flag — this is a manual resend)
    await notifyOrderCreatedEmail({
      userId: order.user_id,
      order,
      lines: getOrderLineSnapshots(order),
    });

    // Mark email as sent (update the timestamp)
    const sentAt = new Date().toISOString();
    const ecpayMeta =
      typeof order.metadata?.ecpay === "object" && order.metadata.ecpay
        ? (order.metadata.ecpay as Record<string, unknown>)
        : {};
    await supabase
      .from("orders")
      .update({
        metadata: {
          ...(order.metadata ?? {}),
          ecpay: { ...ecpayMeta, order_email_sent_at: sentAt },
        },
        updated_at: sentAt,
      })
      .eq("id", order.id);

    return NextResponse.json({ ok: true, sent_at: sentAt, order_id: order.id });
  } catch (e) {
    const message = e instanceof Error ? e.message : "UNKNOWN";
    console.error("[admin][subscriptions][resend-email] failed", {
      subscriptionId: id,
      error: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
