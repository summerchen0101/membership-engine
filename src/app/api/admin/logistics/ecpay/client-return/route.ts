import { decryptEcpayLogisticsData, getEcpayLogisticsConfig, postEcpayLogisticsV2Json } from "@/lib/ecpay-logistics";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { generateMerchantTradeNo } from "@/lib/ecpay";
import type { Order } from "@/types/database";
import { NextResponse } from "next/server";

function redirectHtml(target: string) {
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>物流處理中</title></head><body><script>location.replace(${JSON.stringify(target)});</script></body></html>`;
}

function normalizeReturnTo(raw: string | null, orderId: string): string {
  if (!raw) return `/admin/orders/${orderId}`;
  const trimmed = raw.trim();
  return trimmed.startsWith("/") ? trimmed : `/admin/orders/${orderId}`;
}

async function parseClientReply(req: Request): Promise<{ merchantId: string; rpHeader?: unknown; transCode?: number; transMsg?: string; data: Record<string, unknown> }> {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const merchantId = String(form.get("MerchantID") ?? "");
    const resultData = form.get("ResultData");
    if (typeof resultData === "string" && resultData.trim()) {
      return {
        merchantId,
        rpHeader: undefined,
        transCode: Number(form.get("TransCode") ?? 0),
        transMsg: String(form.get("TransMsg") ?? ""),
        data: JSON.parse(resultData) as Record<string, unknown>,
      };
    }

    const dataEncrypted = String(form.get("Data") ?? "");
    const rpHeaderRaw = form.get("RpHeader");
    return {
      merchantId,
      rpHeader: typeof rpHeaderRaw === "string" ? JSON.parse(rpHeaderRaw) : undefined,
      transCode: Number(form.get("TransCode") ?? 0),
      transMsg: String(form.get("TransMsg") ?? ""),
      data: decryptEcpayLogisticsData<Record<string, unknown>>(dataEncrypted),
    };
  }
  const text = await req.text();
  if (text.includes("ResultData=")) {
    const fields = Object.fromEntries(new URLSearchParams(text));
    const resultData = fields.ResultData;
    if (typeof resultData === "string" && resultData.trim()) {
      return {
        merchantId: String(fields.MerchantID ?? ""),
        rpHeader: undefined,
        transCode: Number(fields.TransCode ?? 0),
        transMsg: String(fields.TransMsg ?? ""),
        data: JSON.parse(resultData) as Record<string, unknown>,
      };
    }
  }
  const parsed = JSON.parse(text) as { MerchantID: string; RpHeader?: unknown; TransCode?: number; TransMsg?: string; Data: string };
  return {
    merchantId: parsed.MerchantID,
    rpHeader: parsed.RpHeader,
    transCode: parsed.TransCode,
    transMsg: parsed.TransMsg,
    data: decryptEcpayLogisticsData<Record<string, unknown>>(parsed.Data),
  };
}

function normalizeClientReply(reply: {
  merchantId: string;
  rpHeader?: unknown;
  transCode?: number;
  transMsg?: string;
  data: Record<string, unknown>;
}) {
  const nestedData = typeof reply.data.Data === "string" ? reply.data.Data : null;
  const hasTempLogisticsId = typeof reply.data.TempLogisticsID === "string" || typeof reply.data.TempLogisticsID === "number";

  if (!hasTempLogisticsId && nestedData) {
    try {
      const decrypted = decryptEcpayLogisticsData<Record<string, unknown>>(nestedData);
      return {
        merchantId: String(reply.data.MerchantID ?? reply.merchantId ?? ""),
        rpHeader: reply.data.RqHeader ?? reply.rpHeader,
        transCode: Number(reply.data.TransCode ?? reply.transCode ?? 0),
        transMsg: String(reply.data.TransMsg ?? reply.transMsg ?? ""),
        data: decrypted,
      };
    } catch {
      return reply;
    }
  }

  return reply;
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId")?.trim();
  const returnTo = normalizeReturnTo(searchParams.get("returnTo"), orderId ?? "");
  if (!orderId) {
    return new NextResponse("orderId is required", { status: 400 });
  }

  let reply;
  try {
    reply = normalizeClientReply(await parseClientReply(req));
  } catch (error) {
    console.error("[ecpay][logistics][v2][client-return] parse failed", {
      at: new Date().toISOString(),
      orderId,
      error: error instanceof Error ? error.message : "UNKNOWN",
    });
    return new NextResponse(redirectHtml(returnTo), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  console.info("[ecpay][logistics][v2][client-return] received", {
    at: new Date().toISOString(),
    orderId,
    transCode: reply.transCode,
    transMsg: reply.transMsg,
    data: reply.data,
  });

  const tempLogisticsId = String(reply.data.TempLogisticsID ?? "");
  if (!tempLogisticsId) {
    return new NextResponse(redirectHtml(returnTo), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const supabase = createServiceRoleClient();
  const { data: orderRaw, error: orderError } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (orderError || !orderRaw) {
    return new NextResponse(redirectHtml(returnTo), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  const order = orderRaw as Order;

  const merchantTradeNo = `LG${generateMerchantTradeNo().slice(2, 20)}`.slice(0, 20);
  const initialLogisticsMeta = {
    ecpay_v2: {
      merchant_trade_no: merchantTradeNo,
      temp_selection: reply.data,
    },
  };

  await supabase
    .from("orders")
    .update({
      metadata: {
        ...((order.metadata as Record<string, unknown> | null) ?? {}),
        logistics: {
          ...((((order.metadata as Record<string, unknown> | null) ?? {}).logistics as Record<string, unknown> | undefined) ?? {}),
          ...initialLogisticsMeta,
        },
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  const createResult = await postEcpayLogisticsV2Json<{ RtnCode: number; RtnMsg: string; LogisticsID?: string }>(
    getEcpayLogisticsConfig().createByTempTradeUrl,
    {
      TempLogisticsID: tempLogisticsId,
      MerchantTradeNo: merchantTradeNo,
    },
  );

  const queryResult = await postEcpayLogisticsV2Json<Record<string, unknown>>(
    getEcpayLogisticsConfig().queryV2Url,
    {
      MerchantID: getEcpayLogisticsConfig().merchantId,
      MerchantTradeNo: merchantTradeNo,
    },
  );

  const logisticsMeta = {
    ecpay_v2: {
      merchant_trade_no: merchantTradeNo,
      temp_selection: reply.data,
      create_result: createResult.Data,
      query_result: queryResult.Data,
    },
  };

  await supabase
    .from("orders")
    .update({
      shipping_carrier: "ecpay_cvs",
      shipping_method: String(reply.data.LogisticsSubType ?? "").toLowerCase() || "ecpay_cvs",
      shipment_no: String(queryResult.Data.ShipmentNo ?? "") || null,
      tracking_number:
        String(queryResult.Data.CVSPaymentNo ?? queryResult.Data.ShipmentNo ?? "") || null,
      cvs_store_id: String(reply.data.ReceiverStoreID ?? "") || null,
      cvs_store_name: String(reply.data.ReceiverStoreName ?? "") || null,
      shipping_address: String(reply.data.ReceiverAddress ?? order.shipping_address ?? "") || null,
      metadata: {
        ...((order.metadata as Record<string, unknown> | null) ?? {}),
        logistics: logisticsMeta,
      },
      fulfillment_status: "packing",
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (order.subscription_id) {
    const { data: subscriptionRow } = await supabase
      .from("subscriptions")
      .select("metadata")
      .eq("id", order.subscription_id)
      .maybeSingle();
    const subscriptionMetadata = ((subscriptionRow as { metadata?: Record<string, unknown> | null } | null)?.metadata ?? {}) as Record<string, unknown>;
    await supabase
      .from("subscriptions")
      .update({
        metadata: {
          ...subscriptionMetadata,
          delivery: {
            type: "cvs_pickup",
            cvs_subtype: String(reply.data.LogisticsSubType ?? "") || null,
            cvs_store_id: String(reply.data.ReceiverStoreID ?? "") || null,
            cvs_store_name: String(reply.data.ReceiverStoreName ?? "") || null,
            cvs_store_address: String(reply.data.ReceiverAddress ?? "") || null,
          },
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.subscription_id);
  }

  return new NextResponse(redirectHtml(returnTo), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
