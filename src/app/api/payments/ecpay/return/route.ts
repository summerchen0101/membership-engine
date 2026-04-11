import { verifyEcpayCheckMacValue } from "@/lib/ecpay";
import { markOrderPaidFromEcpay, markOrderPaymentFailedFromEcpay } from "@/lib/payments";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const form = await req.formData();
  const payload = Object.fromEntries(
    Array.from(form.entries()).map(([key, value]) => [key, String(value)]),
  ) as Record<string, string>;

  if (!verifyEcpayCheckMacValue(payload)) {
    return new NextResponse("CheckMacValue Error", { status: 400 });
  }

  if (payload.RtnCode === "1") {
    await markOrderPaidFromEcpay(payload);
  } else {
    await markOrderPaymentFailedFromEcpay(payload);
  }

  return new NextResponse("1|OK", {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
