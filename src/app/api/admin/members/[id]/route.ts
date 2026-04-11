import { adminUpdateMember } from "@/services/admin.service";
import type { PatchAdminMemberBody } from "@/types/admin";
import { NextResponse } from "next/server";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Params) {
  const { id } = await ctx.params;
  let body: PatchAdminMemberBody;
  try {
    body = (await req.json()) as PatchAdminMemberBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const ok = await adminUpdateMember(id, body);
  if (!ok) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
