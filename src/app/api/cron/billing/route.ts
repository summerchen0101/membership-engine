import { runBillingJob } from "@/services/billing.service";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function authorize(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

/**
 * Daily billing job — call from Vercel Cron / Cloud Scheduler with:
 *   Authorization: Bearer $CRON_SECRET
 *
 * Query: `?dryRun=1` — compute only, no writes.
 */
export async function POST(req: Request) {
  if (!authorize(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(req.url);
    const dryRun = url.searchParams.get("dryRun") === "1";
    const report = await runBillingJob({ dryRun });
    return NextResponse.json(report);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
