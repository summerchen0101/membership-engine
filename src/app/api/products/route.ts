import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { yuanToCents } from "@/lib/twd-money";
import { createProduct, listPublicProducts } from "@/services/products.service";
import type { GetProductsResponse, PostProductBody } from "@/types/api";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const products = await listPublicProducts();
    const res: GetProductsResponse = { products };
    return NextResponse.json(res);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: PostProductBody;
  try {
    body = (await req.json()) as PostProductBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body?.name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (body.price === undefined || typeof body.price !== "number" || !Number.isFinite(body.price) || body.price < 0) {
    return NextResponse.json({ error: "請提供有效的標準售價（元）" }, { status: 400 });
  }
  if (
    body.addon_price !== undefined &&
    (typeof body.addon_price !== "number" || !Number.isFinite(body.addon_price) || body.addon_price < 0)
  ) {
    return NextResponse.json({ error: "請提供有效的加購價（元）" }, { status: 400 });
  }

  try {
    const price_cents = yuanToCents(body.price);
    const addon_price_cents =
      body.addon_price !== undefined ? yuanToCents(body.addon_price) : undefined;
    const product = await createProduct({
      name: body.name.trim(),
      sku: body.sku,
      price_cents,
      addon_price_cents,
      currency: body.currency,
      is_addon_allowed: body.is_addon_allowed,
      category_id: body.category_id,
      is_active: body.is_active,
      description: body.description,
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SKU_EXISTS") return NextResponse.json({ error: msg }, { status: 409 });
    if (msg === "CATEGORY_NOT_FOUND") return NextResponse.json({ error: msg }, { status: 400 });
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
