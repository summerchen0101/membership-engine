import { DEMO_SUBSCRIPTION_ID } from "@/lib/demo";
import { getSubscriptionDetail } from "@/services/subscription.service";
import type { GetSubscriptionResponse } from "@/types/api";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Params) {
  const { id } = await ctx.params;
  const resolvedId = id === "demo" ? DEMO_SUBSCRIPTION_ID : id;

  try {
    const detail = getSubscriptionDetail(resolvedId);
    if (!detail) {
      return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    const res: GetSubscriptionResponse = detail;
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
