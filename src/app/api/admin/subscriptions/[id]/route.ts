import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { adminUpdateSubscription } from "@/services/admin.service";
import type { PatchAdminSubscriptionBody } from "@/types/admin";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Params) {
  const { id } = await ctx.params;
  let body: PatchAdminSubscriptionBody;
  try {
    body = (await req.json()) as PatchAdminSubscriptionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const ok = await adminUpdateSubscription(id, body);
    if (!ok) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") return supabaseAdapterNotImplementedResponse();
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
