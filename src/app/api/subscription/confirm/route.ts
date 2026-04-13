import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { billSubscriptionImmediatelyIfFirstOrder } from "@/services/billing.service";
import { confirmSubscriptionCycle } from "@/services/subscription.service";
import {
  getSubscriptionConfirmPayload,
  submitSubscriptionConfirm,
} from "@/services/subscription-confirm.service";
import type {
  GetSubscriptionConfirmResponse,
  PostConfirmBody,
  PostConfirmResponse,
  PostSubscriptionConfirmAddonInput,
  PostSubscriptionConfirmBody,
} from "@/types/api";
import { NextResponse } from "next/server";

function isNewConfirmBody(b: unknown): b is PostSubscriptionConfirmBody {
  if (!b || typeof b !== "object") return false;
  const o = b as Record<string, unknown>;
  return (
    typeof o.subscription_id === "string" &&
    typeof o.cycle_id === "string" &&
    Array.isArray(o.addons)
  );
}

function normalizeAddonInputs(
  raw: PostSubscriptionConfirmAddonInput[],
): { product_id: string; quantity: number; credit_used_cents: number }[] {
  return raw.map((a) => ({
    product_id: String(a.product_id),
    quantity: Math.max(0, Math.floor(Number(a.quantity) || 0)),
    credit_used_cents: Math.max(
      0,
      Math.floor(Number(a.credit_used_cents ?? a.credit_used ?? 0)),
    ),
  }));
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const subscriptionId =
    url.searchParams.get("subscription_id") ?? url.searchParams.get("subscriptionId");
  if (!subscriptionId?.trim()) {
    return NextResponse.json({ error: "subscription_id is required" }, { status: 400 });
  }

  try {
    const payload = await getSubscriptionConfirmPayload(subscriptionId.trim());
    const res: GetSubscriptionConfirmResponse = {
      subscription: payload.subscription,
      plan: payload.plan,
      cycle_date: payload.cycle_date,
      cycle: payload.cycle,
      order_id: payload.order_id,
      payment_required: payload.payment_required,
      available_credit_cents: payload.available_credit_cents,
      addon_products: payload.addon_products,
      existing_addons: payload.existing_addons,
      user_display_name: payload.user_display_name ?? null,
      user_phone: payload.user_phone ?? null,
      user_email: payload.user_email ?? null,
    };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUBSCRIPTION_NOT_FOUND") {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (isNewConfirmBody(body)) {
    const addons = normalizeAddonInputs(body.addons);
    try {
      const result = await submitSubscriptionConfirm({
        subscription_id: body.subscription_id.trim(),
        cycle_id: body.cycle_id.trim(),
        addons: addons.map((a) => ({
          product_id: a.product_id,
          quantity: a.quantity,
          credit_used: a.credit_used_cents,
        })),
        subscriber_name: typeof body.subscriber_name === "string" ? body.subscriber_name.trim() || undefined : undefined,
        subscriber_phone: typeof body.subscriber_phone === "string" ? body.subscriber_phone.trim() || undefined : undefined,
        recipient_name: typeof body.recipient_name === "string" ? body.recipient_name.trim() || undefined : undefined,
        recipient_phone: typeof body.recipient_phone === "string" ? body.recipient_phone.trim() || undefined : undefined,
      });
      return NextResponse.json(result satisfies PostConfirmResponse);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "UNKNOWN";
      if (msg === "SUBSCRIPTION_NOT_FOUND" || msg === "CYCLE_NOT_FOUND") {
        return NextResponse.json({ error: msg }, { status: 404 });
      }
      if (
        msg === "CYCLE_NOT_PENDING" ||
        msg === "CYCLE_WRONG_SUBSCRIPTION" ||
        msg === "DUPLICATE_ADDON_PRODUCT"
      ) {
        return NextResponse.json({ error: msg }, { status: 409 });
      }
      if (
        msg === "PRODUCT_NOT_ALLOWED" ||
        msg === "CREDIT_EXCEEDS_BALANCE" ||
        msg === "CREDIT_EXCEEDS_LINE" ||
        msg === "CREDIT_WITHOUT_QUANTITY"
      ) {
        return NextResponse.json({ error: msg }, { status: 400 });
      }
      if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
        return supabaseAdapterNotImplementedResponse();
      }
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  const legacy = body as PostConfirmBody;
  if (!legacy?.cycle_id) {
    return NextResponse.json(
      { error: "cycle_id is required, or send subscription_id + cycle_id + addons" },
      { status: 400 },
    );
  }

  try {
    const cycle = await confirmSubscriptionCycle(legacy.cycle_id, legacy.credit_to_apply_cents);
    const firstOrderResult = await billSubscriptionImmediatelyIfFirstOrder(cycle.subscription_id);
    if (firstOrderResult && firstOrderResult.outcome !== "billed" && firstOrderResult.outcome !== "skipped_duplicate_order") {
      return NextResponse.json({ error: firstOrderResult.message ?? `FIRST_ORDER_BILLING_${firstOrderResult.outcome}` }, { status: 500 });
    }
    const res: PostConfirmResponse = {
      cycle_id: cycle.id,
      status: "confirmed",
      order_id: firstOrderResult?.order_id,
      payment_required:
        typeof firstOrderResult?.order_total_cents === "number" ? firstOrderResult.order_total_cents > 0 : undefined,
    };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "CYCLE_NOT_FOUND") return NextResponse.json({ error: msg }, { status: 404 });
    if (msg === "CYCLE_NOT_PENDING") return NextResponse.json({ error: msg }, { status: 409 });
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
