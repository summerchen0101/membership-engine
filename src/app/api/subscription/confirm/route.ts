import { confirmSubscriptionCycle } from "@/services/subscription.service";
import type { PostConfirmBody, PostConfirmResponse } from "@/types/api";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: PostConfirmBody;
  try {
    body = (await req.json()) as PostConfirmBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body?.cycle_id) {
    return NextResponse.json({ error: "cycle_id is required" }, { status: 400 });
  }

  try {
    const cycle = confirmSubscriptionCycle(body.cycle_id, body.credit_to_apply_cents);
    const res: PostConfirmResponse = { cycle_id: cycle.id, status: "confirmed" };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "CYCLE_NOT_FOUND") return NextResponse.json({ error: msg }, { status: 404 });
    if (msg === "CYCLE_NOT_PENDING") return NextResponse.json({ error: msg }, { status: 409 });
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return NextResponse.json(
        { error: "Set USE_MOCK_DB=true or implement Supabase adapter" },
        { status: 501 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
