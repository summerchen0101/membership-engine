import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { adminListProducts } from "@/services/admin.service";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({ products: await adminListProducts() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
