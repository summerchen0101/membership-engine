import { createShipment, getOrderForShipment } from "@/lib/logistics/providers";
import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { adminMarkShipped } from "@/services/admin.service";
import type { PatchAdminShipmentBody } from "@/types/admin";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ orderId: string }> };

export async function PATCH(req: Request, ctx: Params) {
  const { orderId } = await ctx.params;
  let body: PatchAdminShipmentBody;
  try {
    body = (await req.json()) as PatchAdminShipmentBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const provider = body.shipping_carrier ?? "manual";

  try {
    const sourceOrder = await getOrderForShipment(orderId);
    if (!sourceOrder) {
      return NextResponse.json({ error: "ORDER_NOT_FOUND" }, { status: 404 });
    }

    const shipment = await createShipment({
      order: sourceOrder,
      provider,
      shipping_method: body.shipping_method ?? null,
      tracking_number: typeof body.tracking_number === "string" ? body.tracking_number : null,
      weight_kg: typeof body.weight_kg === "number" ? body.weight_kg : null,
    });

    const order = await adminMarkShipped(orderId, shipment);
    if (!order) return NextResponse.json({ error: "NOT_FOUND_OR_ALREADY_SHIPPED" }, { status: 409 });
    return NextResponse.json({ order });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    if (msg === "HCT_RECIPIENT_REQUIRED") {
      return NextResponse.json({ error: "HCT_RECIPIENT_REQUIRED" }, { status: 400 });
    }
    if (msg === "ECPAY_LOGISTICS_NOT_IMPLEMENTED") {
      return NextResponse.json({ error: msg }, { status: 501 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
