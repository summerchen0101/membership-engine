import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { deleteCategory, updateCategory } from "@/services/categories.service";
import type { PutCategoryBody } from "@/types/api";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Params) {
  const { id } = await ctx.params;
  let body: PutCategoryBody;
  try {
    body = (await req.json()) as PutCategoryBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.name === undefined && body.sort_order === undefined && body.is_active === undefined) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  try {
    const category = await updateCategory(id, body);
    if (!category) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ category });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: Params) {
  const { id } = await ctx.params;
  try {
    const ok = await deleteCategory(id);
    if (!ok) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
