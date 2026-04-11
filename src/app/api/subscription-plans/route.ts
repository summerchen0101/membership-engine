import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { listPublicSubscriptionPlans } from "@/services/plans.service";
import type { GetSubscriptionPlansResponse } from "@/types/api";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const plans = await listPublicSubscriptionPlans();
    const res: GetSubscriptionPlansResponse = { plans };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
