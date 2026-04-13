import { getAppUrl, getOrderForShipment, sanitizeEcpayGoodsName, sanitizeEcpayPersonName } from "@/lib/logistics-v2-shared";
import {
  buildEcpayLogisticsV2Envelope,
  decryptEcpayLogisticsData,
  getEcpayLogisticsConfig,
} from "@/lib/ecpay-logistics";
import { NextResponse } from "next/server";

async function runLogisticsSelection(req: Request): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId")?.trim();
  const goodsAmount = Math.min(20000, Math.max(1, Number(searchParams.get("goodsAmount") || "19999")));
  if (!orderId) {
    return new NextResponse("orderId is required", { status: 400 });
  }

  const order = await getOrderForShipment(orderId);
  if (!order) {
    return new NextResponse("ORDER_NOT_FOUND", { status: 404 });
  }

  const config = getEcpayLogisticsConfig();
  const appUrl = getAppUrl();
  if (!appUrl) {
    return new NextResponse("APP_URL_REQUIRED_FOR_LOGISTICS", { status: 500 });
  }
  if (!config.senderZipCode || !config.senderAddress || !config.senderCellPhone) {
    return new NextResponse("ECPAY_LOGISTICS_SENDER_PROFILE_INCOMPLETE", { status: 500 });
  }

  const logisticsTypeRaw = (searchParams.get("logisticsType")?.trim().toUpperCase() || "CVS") as string;
  const logisticsType = logisticsTypeRaw === "HOME" ? "HOME" : "CVS";
  const method = (
    searchParams.get("method")?.trim() ||
    (logisticsType === "HOME" ? "TCAT" : "UNIMARTC2C")
  ).toUpperCase();
  const data = {
    TempLogisticsID: "0",
    GoodsAmount: goodsAmount,
    IsCollection: "N",
    GoodsName: sanitizeEcpayGoodsName("會員訂閱商品"),
    SenderName: sanitizeEcpayPersonName(config.senderName, "堅果之間"),
    SenderZipCode: config.senderZipCode,
    SenderAddress: config.senderAddress,
    Remark: "subscription-order",
    ServerReplyURL: `${appUrl}/api/logistics/ecpay/return`,
    /** ECPay limits this to 200 chars; redirect target is resolved in client-return from `orderId` + DB. */
    ClientReplyURL: `${appUrl}/api/admin/logistics/ecpay/client-return?orderId=${encodeURIComponent(orderId)}`,
    ReceiverCellPhone: order.recipient_phone?.replace(/[^\d]/g, "") || "",
    ReceiverPhone: order.recipient_phone ?? "",
    ReceiverName: sanitizeEcpayPersonName(order.recipient_name, "會員"),
    SenderCellPhone: config.senderCellPhone,
    LogisticsType: logisticsType,
    LogisticsSubType: method,
  };

  const envelope = buildEcpayLogisticsV2Envelope(data);
  console.info("[ecpay][logistics][v2][selection] payload", {
    at: new Date().toISOString(),
    orderId,
    logisticsType,
    method,
    envelope,
  });

  const response = await fetch(config.redirectSelectionUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const text = await response.text();

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const json = JSON.parse(text) as {
        MerchantID?: string;
        RpHeader?: { Timestamp?: string | number };
        TransCode?: number;
        TransMsg?: string;
        Data?: string;
      };
      const decrypted = json.Data ? decryptEcpayLogisticsData<Record<string, unknown>>(json.Data) : null;
      console.info("[ecpay][logistics][v2][selection] response-json", {
        at: new Date().toISOString(),
        orderId,
        transCode: json.TransCode,
        transMsg: json.TransMsg,
        decrypted,
      });
    } catch (error) {
      console.warn("[ecpay][logistics][v2][selection] response-json-parse-failed", {
        at: new Date().toISOString(),
        orderId,
        error: error instanceof Error ? error.message : "UNKNOWN",
        text,
      });
    }
  } else {
    console.info("[ecpay][logistics][v2][selection] response-html", {
      at: new Date().toISOString(),
      orderId,
      contentType,
      preview: text.slice(0, 200),
    });
  }

  if (!response.ok) {
    return new NextResponse(text || "ECPAY_LOGISTICS_SELECTION_FAILED", { status: response.status });
  }

  return new NextResponse(text, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function GET(req: Request) {
  return runLogisticsSelection(req);
}

/** 防禦：若上游以 POST 導向此 URL（例如誤設回跳），與 GET 相同處理，避免 405。 */
export async function POST(req: Request) {
  return runLogisticsSelection(req);
}
