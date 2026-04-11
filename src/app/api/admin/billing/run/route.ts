import { runBillingJob } from "@/services/billing.service";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: { dryRun?: boolean } | null = null;
  try {
    body = (await req.json().catch(() => null)) as { dryRun?: boolean } | null;
  } catch {
    body = null;
  }

  const dryRun = body?.dryRun !== false;

  try {
    const report = await runBillingJob({ dryRun, asOf: new Date(), source: "admin_manual" });
    return NextResponse.json(report);
  } catch (e) {
    const message = e instanceof Error ? e.message : "UNKNOWN";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
