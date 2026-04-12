import { createShipment, getOrderForShipment } from "@/lib/logistics/providers";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: { order_id?: string; weight_kg?: number } | null = null;
  try {
    body = (await req.json()) as { order_id?: string; weight_kg?: number };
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
      provider: "hct",
      shipping_method: "home_delivery",
      weight_kg: typeof body?.weight_kg === "number" ? body.weight_kg : 1,
    });
    return NextResponse.json({ result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
