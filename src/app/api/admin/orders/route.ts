import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { adminListOrders } from "@/services/admin.service";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({ orders: await adminListOrders() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
