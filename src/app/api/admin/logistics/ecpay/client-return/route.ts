import { decryptEcpayLogisticsData, getEcpayLogisticsConfig, postEcpayLogisticsV2Json } from "@/lib/ecpay-logistics";
import { buildEcpayBrowserReturnHtml, toAbsoluteAppUrl } from "@/lib/ecpay-browser-return";
import { mergeOrderLogisticsV2Metadata } from "@/lib/order-metadata";
import { deriveShippingProfileFromInput } from "@/lib/shipping-profile";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { generateMerchantTradeNo } from "@/lib/ecpay";
import type { Order } from "@/types/database";
import { NextResponse } from "next/server";

function redirectHtml(target: string) {
  return buildEcpayBrowserReturnHtml(toAbsoluteAppUrl(target));
}

/** Prefer explicit `returnTo` (internal path only); else subscription confirm when linked; else admin order. */
function resolveRedirectUrl(
  returnToParam: string | null,
  orderId: string,
  orderRow: { subscription_id: string | null } | null,
): string {
  const raw = returnToParam?.trim();
  if (raw && raw.startsWith("/")) return raw;
  if (orderRow?.subscription_id) {
    return `/subscription/confirm?subscriptionId=${encodeURIComponent(orderRow.subscription_id)}&orderId=${encodeURIComponent(orderId)}`;
  }
  return `/admin/orders/${encodeURIComponent(orderId)}`;
}

/** 綠界選完物流後導回確認頁時帶上，避免 RSC 讀到舊訂單又 redirect 回綠界表單造成迴圈。 */
function withLogisticsDoneQuery(target: string): string {
  if (!target.startsWith("/subscription/confirm")) return target;
  const sep = target.includes("?") ? "&" : "?";
  return `${target}${sep}logisticsDone=1`;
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

function toNullableString(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text ? text : null;
}

function readReplyField(replyData: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    if (key in replyData) {
      const v = toNullableString(replyData[key]);
      if (v) return v;
    }
  }
  return null;
}

function normalizeDelivery(replyData: Record<string, unknown>, order: Order) {
  const rawLogisticsType = readReplyField(replyData, [
    "LogisticsType",
    "logisticsType",
    "logistics_type",
    "Type",
  ]);
  const rawLogisticsSubType = readReplyField(replyData, [
    "LogisticsSubType",
    "logisticsSubType",
    "logistics_sub_type",
    "SubType",
  ]);
  const shippingProfile = deriveShippingProfileFromInput({
    shippingCarrier: order.shipping_carrier,
    shippingMethod: order.shipping_method,
    rawLogisticsType:
      rawLogisticsType || (/(TCAT|POST)/i.test(rawLogisticsSubType ?? "") ? "HOME" : "CVS"),
    rawLogisticsSubType,
    cvsStoreId:
      readReplyField(replyData, ["ReceiverStoreID", "receiverStoreID", "ReceiverStoreId"]) ??
      order.cvs_store_id,
    shippingAddress:
      readReplyField(replyData, ["ReceiverAddress", "ReceiverAddressDetail", "ReceiverAddr"]) ??
      order.shipping_address,
  });
  const logisticsType = shippingProfile.logisticsType ?? "CVS";
  const logisticsSubType = shippingProfile.logisticsSubType;
  const receiverName =
    readReplyField(replyData, ["ReceiverName", "receiverName", "receiver_name"]) ??
    order.recipient_name ??
    null;
  const receiverPhone =
    readReplyField(replyData, [
      "ReceiverCellphone",
      "ReceiverCellPhone",
      "ReceiverMobile",
      "ReceiverPhone",
      "receiverCellphone",
      "receiverCellPhone",
      "receiverMobile",
      "receiverPhone",
      "receiver_phone",
    ]) ??
    order.recipient_phone ??
    null;
  const receiverAddress =
    readReplyField(replyData, [
      "ReceiverAddress",
      "ReceiverAddressDetail",
      "ReceiverAddr",
      "receiverAddress",
      "receiver_address",
      "receiverAddr",
      "ReceiverStoreAddr",
      "ReceiverStoreAddress",
    ]) ??
    order.shipping_address ??
    null;

  if (logisticsType === "HOME") {
    // Map LogisticsSubType to a readable carrier identifier:
    // TCAT → 黑貓宅急便, POST → 中華郵政
    const subTypeUpper = (logisticsSubType ?? "TCAT").toUpperCase();
    const homeCarrier =
      subTypeUpper === "TCAT" ? "tcat" :
      subTypeUpper === "POST" ? "post" :
      "ecpay_home";
    return {
      shipping_carrier: homeCarrier,
      shipping_method: "home_delivery",
      fulfillment_status: "packing" as const,
      recipient_name: receiverName,
      recipient_phone: receiverPhone,
      shipping_address: receiverAddress,
      cvs_store_id: null,
      cvs_store_name: null,
      cvs_store_address: null,
      delivery_metadata: {
        type: "home_delivery" as const,
        home_subtype: logisticsSubType ?? "TCAT",
        carrier_subtype: logisticsSubType ?? "TCAT",
        address: receiverAddress,
      },
    };
  }

  return {
    shipping_carrier: "ecpay_cvs",
    shipping_method: (logisticsSubType ?? "UNIMARTC2C").toLowerCase(),
    fulfillment_status: "packing" as const,
    recipient_name: receiverName,
    recipient_phone: receiverPhone,
    shipping_address: receiverAddress,
    cvs_store_id: toNullableString(replyData.ReceiverStoreID),
    cvs_store_name: toNullableString(replyData.ReceiverStoreName),
    cvs_store_address: receiverAddress,
    delivery_metadata: {
      type: "cvs_pickup" as const,
      cvs_subtype: logisticsSubType ?? "UNIMARTC2C",
      cvs_store_id: toNullableString(replyData.ReceiverStoreID),
      cvs_store_name: toNullableString(replyData.ReceiverStoreName),
      cvs_store_address: receiverAddress,
    },
  };
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId")?.trim();
  if (!orderId) {
    return new NextResponse("orderId is required", { status: 400 });
  }

  const supabase = createServiceRoleClient();
  const { data: orderForRedirect } = await supabase
    .from("orders")
    .select("subscription_id")
    .eq("id", orderId)
    .maybeSingle();
  const redirectUrl = resolveRedirectUrl(
    searchParams.get("returnTo"),
    orderId,
    orderForRedirect as { subscription_id: string | null } | null,
  );

  let reply;
  try {
    reply = normalizeClientReply(await parseClientReply(req));
  } catch (error) {
    console.error("[ecpay][logistics][v2][client-return] parse failed", {
      at: new Date().toISOString(),
      orderId,
      error: error instanceof Error ? error.message : "UNKNOWN",
    });
    return new NextResponse(redirectHtml(redirectUrl), {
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
    return new NextResponse(redirectHtml(redirectUrl), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const { data: orderRaw, error: orderError } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (orderError || !orderRaw) {
    return new NextResponse(redirectHtml(redirectUrl), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  const order = orderRaw as Order;

  const merchantTradeNo = `LG${generateMerchantTradeNo().slice(2, 20)}`.slice(0, 20);
  const initialLogisticsV2Meta = {
    merchant_trade_no: merchantTradeNo,
    temp_selection: reply.data,
  };

  const { error: initialMetaError } = await supabase
    .from("orders")
    .update({
      metadata: mergeOrderLogisticsV2Metadata(order, initialLogisticsV2Meta),
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (initialMetaError) {
    console.error("[ecpay][logistics][v2][client-return] initial metadata update failed", {
      at: new Date().toISOString(),
      orderId,
      error: initialMetaError.message,
    });
    return new NextResponse(redirectHtml(redirectUrl), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  try {
    const logisticsCfg = getEcpayLogisticsConfig();
    const createResult = await postEcpayLogisticsV2Json<{ RtnCode: number; RtnMsg: string; LogisticsID?: string }>(
      logisticsCfg.createByTempTradeUrl,
      {
        TempLogisticsID: tempLogisticsId,
        MerchantTradeNo: merchantTradeNo,
      },
    );

    const queryResult = await postEcpayLogisticsV2Json<Record<string, unknown>>(logisticsCfg.queryV2Url, {
      MerchantID: logisticsCfg.merchantId,
      MerchantTradeNo: merchantTradeNo,
    });

    const createData =
      createResult.Data && typeof createResult.Data === "object"
        ? (createResult.Data as Record<string, unknown>)
        : {};
    const queryData =
      queryResult.Data && typeof queryResult.Data === "object"
        ? (queryResult.Data as Record<string, unknown>)
        : {};

    const logisticsV2Meta = {
      merchant_trade_no: merchantTradeNo,
      temp_selection: reply.data,
      create_result: createData,
      query_result: queryData,
      pipeline_trans_code: createResult.TransCode,
      pipeline_trans_msg: createResult.TransMsg,
      query_trans_code: queryResult.TransCode,
      query_trans_msg: queryResult.TransMsg,
    };
    const deliverySource = {
      ...reply.data,
      ...queryData,
    };
    const delivery = normalizeDelivery(deliverySource, order);

    const { error: finalUpdateError } = await supabase
      .from("orders")
      .update({
        shipping_carrier: delivery.shipping_carrier,
        shipping_method: delivery.shipping_method,
        shipment_no: String(queryData.ShipmentNo ?? "") || null,
        tracking_number: String(queryData.CVSPaymentNo ?? queryData.ShipmentNo ?? "") || null,
        recipient_name: delivery.recipient_name,
        recipient_phone: delivery.recipient_phone,
        cvs_store_id: delivery.cvs_store_id,
        cvs_store_name: delivery.cvs_store_name,
        shipping_address: delivery.shipping_address,
        metadata: mergeOrderLogisticsV2Metadata(order, logisticsV2Meta),
        fulfillment_status: delivery.fulfillment_status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);

    if (finalUpdateError) {
      console.error("[ecpay][logistics][v2][client-return] final order update failed", {
        at: new Date().toISOString(),
        orderId,
        error: finalUpdateError.message,
      });
      return new NextResponse(redirectHtml(redirectUrl), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (order.subscription_id) {
      const { data: subscriptionRow } = await supabase
        .from("subscriptions")
        .select("metadata")
        .eq("id", order.subscription_id)
        .maybeSingle();
      const subscriptionMetadata = ((subscriptionRow as { metadata?: Record<string, unknown> | null } | null)
        ?.metadata ?? {}) as Record<string, unknown>;
      const { error: subErr } = await supabase
        .from("subscriptions")
        .update({
          metadata: {
            ...subscriptionMetadata,
            delivery: delivery.delivery_metadata,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.subscription_id);
      if (subErr) {
        console.error("[ecpay][logistics][v2][client-return] subscription metadata update failed", {
          at: new Date().toISOString(),
          orderId,
          subscriptionId: order.subscription_id,
          error: subErr.message,
        });
      }
    }

    return new NextResponse(redirectHtml(withLogisticsDoneQuery(redirectUrl)), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (error) {
    console.error("[ecpay][logistics][v2][client-return] create/query pipeline failed", {
      at: new Date().toISOString(),
      orderId,
      merchantTradeNo,
      tempLogisticsId,
      error: error instanceof Error ? error.message : String(error),
    });
    /** 已寫入 temp_selection；導回確認頁但不帶 logisticsDone，避免略過重試。 */
    return new NextResponse(redirectHtml(redirectUrl), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
}
