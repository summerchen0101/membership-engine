import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { updateSubscriptionPlan } from "@/services/plans.service";
import type { PatchAdminPlanBody } from "@/types/admin";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Params) {
  const { id } = await ctx.params;
  let body: PatchAdminPlanBody;
  try {
    body = (await req.json()) as PatchAdminPlanBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const hasPatch =
    body.slug !== undefined ||
    body.name !== undefined ||
    body.description !== undefined ||
    body.price_cents !== undefined ||
    body.currency !== undefined ||
    body.billing_interval !== undefined ||
    body.trial_days !== undefined ||
    body.active !== undefined ||
    body.packs_per_month !== undefined ||
    body.homepage_slot !== undefined ||
    body.original_price_cents !== undefined ||
    body.recommended !== undefined ||
    body.card_eyebrow !== undefined ||
    body.monthly_credit_cents !== undefined ||
    body.birthday_credit_cents !== undefined ||
    body.member_day_benefit !== undefined ||
    body.benefit_notes !== undefined;
  if (!hasPatch) return NextResponse.json({ error: "No fields to update" }, { status: 400 });

  try {
    const plan = await updateSubscriptionPlan(id, body);
    if (!plan) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ plan });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "PLAN_SLUG_EXISTS") return NextResponse.json({ error: msg }, { status: 409 });
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
