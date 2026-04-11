import { createSubscription } from "@/services/subscription.service";
import type { PostSubscriptionBody, PostSubscriptionResponse } from "@/types/api";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: PostSubscriptionBody;
  try {
    body = (await req.json()) as PostSubscriptionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body?.user_id || !body?.plan_id) {
    return NextResponse.json({ error: "user_id and plan_id are required" }, { status: 400 });
  }

  try {
    const sub = createSubscription({
      user_id: body.user_id,
      plan_id: body.plan_id,
      next_billing_at: body.next_billing_at,
    });
    const res: PostSubscriptionResponse = { subscription_id: sub.id };
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "PLAN_NOT_FOUND" || msg === "USER_NOT_FOUND") {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return NextResponse.json(
        { error: "Set USE_MOCK_DB=true or implement Supabase adapter" },
        { status: 501 },
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
