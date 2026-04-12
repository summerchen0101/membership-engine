import { verifyEcpayCheckMacValue } from "@/lib/ecpay";
import { markOrderPaidFromEcpay, markOrderPaymentFailedFromEcpay } from "@/lib/payments";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const payload = Object.fromEntries(
      Array.from(form.entries()).map(([key, value]) => [key, String(value)]),
    ) as Record<string, string>;

    console.info("[ecpay][return] received", {
      at: new Date().toISOString(),
      merchantTradeNo: payload.MerchantTradeNo ?? null,
      rtnCode: payload.RtnCode ?? null,
      rtnMsg: payload.RtnMsg ?? null,
      tradeNo: payload.TradeNo ?? null,
    });

    if (!verifyEcpayCheckMacValue(payload)) {
      console.error("[ecpay][return] checkmac mismatch", {
        at: new Date().toISOString(),
        merchantTradeNo: payload.MerchantTradeNo ?? null,
        payload,
      });
      return new NextResponse("CheckMacValue Error", { status: 400 });
    }

    try {
      if (payload.RtnCode === "1") {
        await markOrderPaidFromEcpay(payload);
      } else {
        await markOrderPaymentFailedFromEcpay(payload);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message === "ORDER_NOT_FOUND") {
        console.warn("[ecpay][return] order not found, but acknowledging callback", {
          at: new Date().toISOString(),
          merchantTradeNo: payload.MerchantTradeNo ?? null,
          rtnCode: payload.RtnCode ?? null,
          rtnMsg: payload.RtnMsg ?? null,
        });
      } else {
        throw error;
      }
    }

    console.info("[ecpay][return] acknowledged", {
      at: new Date().toISOString(),
      merchantTradeNo: payload.MerchantTradeNo ?? null,
      rtnCode: payload.RtnCode ?? null,
    });

    return new NextResponse("1|OK", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (error) {
    console.error("[ecpay][return] failed", {
      at: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
    });
    return new NextResponse("Callback Error", { status: 500 });
  }
}
