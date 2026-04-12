import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { getSubscriptionDetail } from "@/services/subscription.service";
import type { GetSubscriptionResponse } from "@/types/api";
import type { Product, SubscriptionDetail } from "@/types/database";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

/** Static payload for `GET /api/subscription/demo` (homepage sample link — not a DB id). */
function demoSubscriptionDetail(): SubscriptionDetail {
  const t = "2026-04-12T00:00:00.000Z";
  const userId = "22222222-2222-4222-8222-222222222222";
  const planId = "33333333-3333-4333-8333-333333333333";
  const subId = "11111111-1111-4111-8111-111111111111";
  const cycleId = "44444444-4444-4444-8444-444444444444";
  const addonId = "66666666-6666-4666-8666-666666666666";
  const productId = "55555555-5555-4555-8555-555555555555";

  const product: Product = {
    id: productId,
    sku: "DEMO-ADDON-01",
    name: "加購｜堅果小包（示例）",
    description: "Demo 加購品項",
    price_cents: 12000,
    addon_price_cents: 9900,
    currency: "TWD",
    type: "addon",
    is_addon_allowed: true,
    category_id: null,
    active: true,
    metadata: {},
    created_at: t,
    updated_at: t,
  };

  return {
    subscription: {
      id: subId,
      user_id: userId,
      plan_id: planId,
      status: "active",
      current_period_start: "2026-04-01T00:00:00.000Z",
      current_period_end: "2026-04-30T23:59:59.999Z",
      next_billing_at: "2026-04-25T00:00:00.000Z",
      confirmation_lead_days: 5,
      metadata: { note: "demo", delivery_method: "home" },
      created_at: t,
      updated_at: t,
    },
    plan: {
      id: planId,
      slug: "demo-monthly",
      name: "輕享月訂（示例）",
      description: "首頁「檢視 JSON API」用的靜態範例，不連資料庫。",
      price_cents: 89000,
      currency: "TWD",
      billing_interval: "month",
      trial_days: 0,
      metadata: { packs_per_month: 4, recommended: true },
      active: true,
      created_at: t,
      updated_at: t,
    },
    user: {
      id: userId,
      email: "demo@example.com",
      display_name: "示例會員",
      avatar_url: null,
      phone: "0912345678",
      address: "台北市信義區示例路 1 號",
      created_at: t,
      updated_at: t,
    },
    credits: {
      user_id: userId,
      balance_cents: 5000,
      updated_at: t,
    },
    pending_cycle: {
      id: cycleId,
      subscription_id: subId,
      period_start: "2026-04-01T00:00:00.000Z",
      period_end: "2026-04-30T23:59:59.999Z",
      billing_at: "2026-04-25T00:00:00.000Z",
      status: "pending",
      notified_at: "2026-04-20T08:00:00.000Z",
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
      addons: [
        {
          id: addonId,
          subscription_cycle_id: cycleId,
          subscription_id: subId,
          product_id: productId,
          quantity: 1,
          unit_price_cents: 9900,
          credit_used_cents: 0,
          currency: "TWD",
          created_at: t,
          updated_at: t,
          product,
        },
      ],
    },
    recent_cycles: [
      {
        id: cycleId,
        subscription_id: subId,
        period_start: "2026-04-01T00:00:00.000Z",
        period_end: "2026-04-30T23:59:59.999Z",
        billing_at: "2026-04-25T00:00:00.000Z",
        status: "pending",
        notified_at: "2026-04-20T08:00:00.000Z",
        user_action_at: null,
        metadata: {},
        created_at: t,
        updated_at: t,
      },
    ],
  };
}

export async function GET(_req: Request, ctx: Params) {
  const { id } = await ctx.params;
  const raw = id?.trim() ?? "";
  if (raw.toLowerCase() === "demo") {
    const res: GetSubscriptionResponse = demoSubscriptionDetail();
    return NextResponse.json(res);
  }

  try {
    const detail = await getSubscriptionDetail(raw);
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
