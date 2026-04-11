import { sendOrderCreatedPreviewEmail, sendTestEmail } from "@/lib/notifications";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: { email?: string; template?: string };
  try {
    body = (await req.json()) as { email?: string; template?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = body.email?.trim();
  if (!email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  try {
    if (body.template === "order-created") {
      await sendOrderCreatedPreviewEmail(email);
    } else {
      await sendTestEmail(email);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : "UNKNOWN";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
