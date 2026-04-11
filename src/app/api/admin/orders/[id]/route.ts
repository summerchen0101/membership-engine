import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { adminGetOrder } from "@/services/admin.service";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Params) {
  const { id } = await ctx.params;
  try {
    const order = await adminGetOrder(id);
    if (!order) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ order });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
