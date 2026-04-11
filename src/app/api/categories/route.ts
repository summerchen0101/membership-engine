import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { createCategory, listCategories } from "@/services/categories.service";
import type { PostCategoryBody } from "@/types/api";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({ categories: await listCategories() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: PostCategoryBody;
  try {
    body = (await req.json()) as PostCategoryBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body?.name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  try {
    const category = await createCategory({
      name: body.name.trim(),
      sort_order: body.sort_order,
      is_active: body.is_active,
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
