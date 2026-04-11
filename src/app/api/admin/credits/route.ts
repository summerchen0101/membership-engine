import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import {
  adminAdjustUserCredit,
  adminListCredits,
  adminListRecentCreditAdjustments,
} from "@/services/admin.service";
import type { AdjustAdminCreditBody } from "@/types/admin";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const [credits, adjustments] = await Promise.all([
      adminListCredits(),
      adminListRecentCreditAdjustments(),
    ]);
    return NextResponse.json({ credits, adjustments });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: AdjustAdminCreditBody;
  try {
    body = (await req.json()) as AdjustAdminCreditBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const user_id = body.user_id?.trim() ?? "";
  if (!user_id) return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  if (!Number.isFinite(body.delta_cents) || Math.trunc(body.delta_cents) === 0) {
    return NextResponse.json({ error: "delta_cents must be non-zero" }, { status: 400 });
  }

  try {
    const result = await adminAdjustUserCredit({ ...body, user_id });
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "USER_NOT_FOUND") {
      return NextResponse.json(
        {
          error: "MEMBER_NOT_FOUND",
          message: "找不到此會員：資料庫沒有對應的會員列，且 Auth 也查無此使用者。",
        },
        { status: 422 },
      );
    }
    if (msg.startsWith("AUTH_ADMIN_LOOKUP_FAILED:")) {
      const detail = msg.slice("AUTH_ADMIN_LOOKUP_FAILED:".length).trim();
      return NextResponse.json(
        {
          error: "AUTH_ADMIN_LOOKUP_FAILED",
          message: "無法向 Supabase Auth 查詢使用者，請確認 SUPABASE_SERVICE_ROLE_KEY 與專案設定。",
          detail,
        },
        { status: 502 },
      );
    }
    if (msg === "INVALID_CREDIT_DELTA" || msg === "CREDIT_BALANCE_NEGATIVE") {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
