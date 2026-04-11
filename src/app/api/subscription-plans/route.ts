import { listPublicSubscriptionPlans } from "@/services/plans.service";
import type { GetSubscriptionPlansResponse } from "@/types/api";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const plans = listPublicSubscriptionPlans();
    const res: GetSubscriptionPlansResponse = { plans };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return NextResponse.json(
        { error: "Set USE_MOCK_DB=true or implement Supabase adapter" },
        { status: 501 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
