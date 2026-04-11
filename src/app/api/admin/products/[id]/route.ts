import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { adminUpdateProduct } from "@/services/admin.service";
import type { PatchAdminProductBody } from "@/types/admin";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Params) {
  const { id } = await ctx.params;
  let body: PatchAdminProductBody;
  try {
    body = (await req.json()) as PatchAdminProductBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const hasPatch =
    body.is_addon_allowed !== undefined ||
    body.price_cents !== undefined ||
    body.addon_price_cents !== undefined ||
    body.category_id !== undefined ||
    body.active !== undefined;
  if (!hasPatch) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  if (body.price_cents !== undefined && (!Number.isFinite(body.price_cents) || body.price_cents < 0)) {
    return NextResponse.json({ error: "Invalid price_cents" }, { status: 400 });
  }
  if (
    body.addon_price_cents !== undefined &&
    (!Number.isFinite(body.addon_price_cents) || body.addon_price_cents < 0)
  ) {
    return NextResponse.json({ error: "Invalid addon_price_cents" }, { status: 400 });
  }

  try {
    const product = await adminUpdateProduct(id, {
      is_addon_allowed: body.is_addon_allowed,
      price_cents: body.price_cents,
      addon_price_cents: body.addon_price_cents,
      category_id: body.category_id,
      active: body.active,
    });
    if (!product) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ product });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "CATEGORY_NOT_FOUND") {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
