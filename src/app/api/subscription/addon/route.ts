import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { setSubscriptionAddon } from "@/services/subscription.service";
import type { PostAddonBody, PostAddonResponse } from "@/types/api";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: PostAddonBody;
  try {
    body = (await req.json()) as PostAddonBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body?.cycle_id || !body?.product_id || body.quantity === undefined || body.quantity === null) {
    return NextResponse.json(
      { error: "cycle_id, product_id, and quantity are required" },
      { status: 400 },
    );
  }
  if (!Number.isFinite(body.quantity) || body.quantity < 0) {
    return NextResponse.json({ error: "quantity must be >= 0" }, { status: 400 });
  }

  try {
    const addon = await setSubscriptionAddon({
      cycle_id: body.cycle_id,
      product_id: body.product_id,
      quantity: Math.floor(body.quantity),
    });
    if (!addon) {
      return NextResponse.json({ removed: true, product_id: body.product_id });
    }
    const res: PostAddonResponse = {
      addon: {
        id: addon.id,
        product_id: addon.product_id,
        quantity: addon.quantity,
        unit_price_cents: addon.unit_price_cents,
      },
    };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "CYCLE_NOT_FOUND") return NextResponse.json({ error: msg }, { status: 404 });
    if (msg === "CYCLE_NOT_PENDING") return NextResponse.json({ error: msg }, { status: 409 });
    if (msg === "PRODUCT_NOT_ALLOWED") return NextResponse.json({ error: msg }, { status: 400 });
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
