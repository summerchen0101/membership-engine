import { verifyEcpayCheckMacValue } from "@/lib/ecpay";
import { markOrderPaymentPendingFromEcpay } from "@/lib/payments";
import { NextResponse } from "next/server";

/**
 * 綠界 PaymentInfoURL：非即時付款（ATM、超商代碼等）取號成功後 Server POST 至此。
 * 與 ReturnURL（實際入帳完成）分開。
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const payload = Object.fromEntries(
      Array.from(form.entries()).map(([key, value]) => [key, String(value)]),
    ) as Record<string, string>;

    console.info("[ecpay][payment-info] received", {
      at: new Date().toISOString(),
      merchantTradeNo: payload.MerchantTradeNo ?? null,
      rtnCode: payload.RtnCode ?? null,
      rtnMsg: payload.RtnMsg ?? null,
    });

    if (!verifyEcpayCheckMacValue(payload)) {
      console.error("[ecpay][payment-info] checkmac mismatch", {
        at: new Date().toISOString(),
        merchantTradeNo: payload.MerchantTradeNo ?? null,
      });
      return new NextResponse("CheckMacValue Error", { status: 400 });
    }

    try {
      await markOrderPaymentPendingFromEcpay(payload);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message === "ORDER_NOT_FOUND") {
        console.warn("[ecpay][payment-info] order not found, acknowledging", {
          at: new Date().toISOString(),
          merchantTradeNo: payload.MerchantTradeNo ?? null,
        });
      } else {
        throw error;
      }
    }

    return new NextResponse("1|OK", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (error) {
    console.error("[ecpay][payment-info] failed", {
      at: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
    });
    return new NextResponse("Callback Error", { status: 500 });
  }
}
