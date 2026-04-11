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

  const tracking = typeof body.tracking_number === "string" ? body.tracking_number : "";

  try {
    const order = await adminMarkShipped(orderId, tracking);
    if (!order) return NextResponse.json({ error: "NOT_FOUND_OR_ALREADY_SHIPPED" }, { status: 409 });
    return NextResponse.json({ order });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
