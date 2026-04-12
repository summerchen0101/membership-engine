import { getOrderById } from "@/lib/payments";
import { getOrderLineSnapshots } from "@/types/database";
import { NextResponse } from "next/server";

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

    const lines = getOrderLineSnapshots(order);
    const planLine = lines.find((line) => line.kind === "subscription_plan");
    const addonLines = lines.filter((line) => line.kind === "addon");
    const logistics = (order.metadata?.logistics as Record<string, unknown> | undefined) ?? undefined;
    const ecpayV2 = (logistics?.ecpay_v2 as Record<string, unknown> | undefined) ?? undefined;
    const tempSelection = (ecpayV2?.temp_selection as Record<string, unknown> | undefined) ?? undefined;

    return NextResponse.json({
      id: order.id,
      currency: order.currency,
      total_cents: order.total_cents,
      payment_status: order.payment_status,
      payment_required: order.total_cents > 0 && order.payment_status !== "paid",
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
      recipient_name: order.recipient_name,
      recipient_phone: order.recipient_phone,
      shipping_address: order.shipping_address,
      cvs_store_id: order.cvs_store_id,
      cvs_store_name: order.cvs_store_name,
      cvs_store_address: order.cvs_store_address,
      preferred_cvs_subtype:
        typeof tempSelection?.LogisticsSubType === "string"
          ? tempSelection.LogisticsSubType
          : order.shipping_method?.toUpperCase() ?? null,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "UNKNOWN" },
      { status: 500 },
    );
  }
}
