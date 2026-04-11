import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import {
  createSubscriptionPlan,
  listAdminSubscriptionPlans,
} from "@/services/plans.service";
import type { CreateAdminPlanBody } from "@/types/admin";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({ plans: await listAdminSubscriptionPlans() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: CreateAdminPlanBody;
  try {
    body = (await req.json()) as CreateAdminPlanBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.slug?.trim()) return NextResponse.json({ error: "slug is required" }, { status: 400 });
  if (!body.name?.trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });
  if (!Number.isFinite(body.price_cents) || body.price_cents < 0) {
    return NextResponse.json({ error: "price_cents is required" }, { status: 400 });
  }

  try {
    const plan = await createSubscriptionPlan({
      slug: body.slug,
      name: body.name,
      description: body.description,
      price_cents: body.price_cents,
      currency: body.currency,
      billing_interval: body.billing_interval,
      trial_days: body.trial_days,
      active: body.active,
      packs_per_month: body.packs_per_month,
      homepage_slot: body.homepage_slot,
      original_price_cents: body.original_price_cents,
      recommended: body.recommended,
      card_eyebrow: body.card_eyebrow,
      monthly_credit_cents: body.monthly_credit_cents,
      birthday_credit_cents: body.birthday_credit_cents,
      member_day_benefit: body.member_day_benefit,
      benefit_notes: body.benefit_notes,
    });
    return NextResponse.json({ plan }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "PLAN_SLUG_EXISTS") return NextResponse.json({ error: msg }, { status: 409 });
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
