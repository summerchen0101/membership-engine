import { verifyEcpayCheckMacValue } from "@/lib/ecpay";
import { buildEcpayBrowserReturnHtml, toAbsoluteAppUrl } from "@/lib/ecpay-browser-return";
import { getOrderByMerchantTradeNo } from "@/lib/payments";
import { NextResponse } from "next/server";

function originFromRequest(req: Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) return appUrl.replace(/\/$/, "");
  return new URL(req.url).origin;
}

/**
 * 綠界金流完成後以 POST 呼叫 OrderResultURL；不可指向 RSC 頁面（僅 GET 會 405）。
 * 此 handler 驗證 CheckMac 後回傳 HTML：子視窗會把主視窗導向確認頁並自行關閉。
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const payload = Object.fromEntries(
    Array.from(form.entries()).map(([key, value]) => [key, String(value)]),
  ) as Record<string, string>;

  if (!verifyEcpayCheckMacValue(payload)) {
    console.error("[ecpay][order-result] checkmac mismatch", {
      at: new Date().toISOString(),
      merchantTradeNo: payload.MerchantTradeNo ?? null,
    });
    return new NextResponse("CheckMacValue Error", { status: 400 });
  }

  const merchantTradeNo = payload.MerchantTradeNo?.trim();
  if (!merchantTradeNo) {
    return new NextResponse("MerchantTradeNo required", { status: 400 });
  }

  const origin = originFromRequest(req);
  const order = await getOrderByMerchantTradeNo(merchantTradeNo);
  const paidOk = payload.RtnCode === "1";
  const path = order
    ? `${
        paidOk ? "/subscription/complete" : "/subscription/shipping"
      }?orderId=${encodeURIComponent(order.id)}${
        order.subscription_id
          ? `&subscriptionId=${encodeURIComponent(order.subscription_id)}`
          : ""
      }${paidOk ? "&paidReturn=1" : ""}`
    : `/subscribe`;

  const absolute = toAbsoluteAppUrl(path, origin);
  return new NextResponse(buildEcpayBrowserReturnHtml(absolute), {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
