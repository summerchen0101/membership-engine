import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { yuanToCents } from "@/lib/twd-money";
import { updateProduct } from "@/services/products.service";
import type { PutProductBody } from "@/types/api";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Params) {
  const { id } = await ctx.params;
  let body: PutProductBody;
  try {
    body = (await req.json()) as PutProductBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const has =
    body.name !== undefined ||
    body.price !== undefined ||
    body.addon_price !== undefined ||
    body.is_addon_allowed !== undefined ||
    body.category_id !== undefined ||
    body.is_active !== undefined;
  if (!has) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  try {
    if (body.price !== undefined && (typeof body.price !== "number" || !Number.isFinite(body.price) || body.price < 0)) {
      return NextResponse.json({ error: "請提供有效的標準售價（元）" }, { status: 400 });
    }
    if (
      body.addon_price !== undefined &&
      (typeof body.addon_price !== "number" || !Number.isFinite(body.addon_price) || body.addon_price < 0)
    ) {
      return NextResponse.json({ error: "請提供有效的加購價（元）" }, { status: 400 });
    }
    const product = await updateProduct(id, {
      name: body.name,
      price_cents: body.price !== undefined ? yuanToCents(body.price) : undefined,
      addon_price_cents:
        body.addon_price !== undefined ? yuanToCents(body.addon_price) : undefined,
      is_addon_allowed: body.is_addon_allowed,
      category_id: body.category_id,
      is_active: body.is_active,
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
