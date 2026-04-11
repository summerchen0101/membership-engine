import { DEMO_SUBSCRIPTION_ID } from "@/lib/demo";
import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { getSubscriptionDetail } from "@/services/subscription.service";
import type { GetSubscriptionResponse } from "@/types/api";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Params) {
  const { id } = await ctx.params;
  const resolvedId = id === "demo" ? DEMO_SUBSCRIPTION_ID : id;

  try {
    const detail = await getSubscriptionDetail(resolvedId);
    if (!detail) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    const res: GetSubscriptionResponse = detail;
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
