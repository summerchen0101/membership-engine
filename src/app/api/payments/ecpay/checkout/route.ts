import { buildEcpayAutoSubmitHtml } from "@/lib/ecpay";
import { prepareEcpayCheckout } from "@/lib/payments";
import { NextResponse } from "next/server";

function originFromRequest(req: Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) return appUrl.replace(/\/$/, "");
  const url = new URL(req.url);
  return `${url.protocol}//${url.host}`;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId")?.trim();
  if (!orderId) {
    return NextResponse.json({ error: "orderId is required" }, { status: 400 });
  }

  try {
    const { actionUrl, fields } = await prepareEcpayCheckout(orderId, originFromRequest(req));
    return new NextResponse(buildEcpayAutoSubmitHtml(actionUrl, fields), {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
