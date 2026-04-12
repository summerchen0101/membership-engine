import { createShipment, getOrderForShipment } from "@/lib/logistics/providers";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: {
    order_id?: string;
    shipping_method?: string;
    goods_amount_cents?: number;
    cvs_store_id?: string;
    cvs_store_name?: string;
    cvs_store_address?: string;
  } | null = null;
  try {
    body = (await req.json()) as {
      order_id?: string;
      shipping_method?: string;
      goods_amount_cents?: number;
      cvs_store_id?: string;
      cvs_store_name?: string;
      cvs_store_address?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const orderId = body?.order_id?.trim();
  if (!orderId) {
    return NextResponse.json({ error: "order_id is required" }, { status: 400 });
  }

  try {
    const order = await getOrderForShipment(orderId);
    if (!order) return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    const result = await createShipment({
      order,
      provider: "ecpay_cvs",
      shipping_method: body?.shipping_method?.trim() || "unimart_c2c",
      goods_amount_cents:
        typeof body?.goods_amount_cents === "number" ? Math.round(body.goods_amount_cents) : null,
      cvs_store_id: body?.cvs_store_id?.trim() || null,
      cvs_store_name: body?.cvs_store_name?.trim() || null,
      cvs_store_address: body?.cvs_store_address?.trim() || null,
    });
    return NextResponse.json({ result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
