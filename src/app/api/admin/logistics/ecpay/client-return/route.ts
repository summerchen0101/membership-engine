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
    return `/subscription/shipping?subscriptionId=${encodeURIComponent(orderRow.subscription_id)}&orderId=${encodeURIComponent(orderId)}`;
  }
  return `/admin/orders/${encodeURIComponent(orderId)}`;
}

/** 綠界選完物流後導回確認頁時帶上，避免 RSC 讀到舊訂單又 redirect 回綠界表單造成迴圈。 */
function withLogisticsDoneQuery(target: string): string {
  if (!target.startsWith("/subscription/shipping")) return target;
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

/**
 * 綠界「建立訂單／查詢」回傳合併時，query 常覆寫 temp 的收件欄位為空字串或缺漏，
 * 導致後續誤用訂單上舊的 shipping_address（例如會員／訂閱人地址）。若 query 該欄為空，保留 temp。
 */
function mergeDeliverySource(
  tempSelection: Record<string, unknown>,
  queryResult: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...tempSelection, ...queryResult };
  /**
   * 綠界 query payload 偶發回傳與實際選單不一致的 type/subtype（例如 fallback 成 CVS），
   * 會讓確認頁誤判成「未完成收件方式」。這兩個欄位以使用者剛完成的 temp selection 為準。
   */
  const keysAlwaysPreferTemp: string[] = ["LogisticsType", "LogisticsSubType"];
  for (const key of keysAlwaysPreferTemp) {
    const tv = toNullableString(tempSelection[key]);
    if (tv) merged[key] = tempSelection[key];
  }
  const keysPreferTempWhenQueryEmpty: string[] = [
    "ReceiverAddress",
    "ReceiverAddressDetail",
    "ReceiverAddr",
    "ReceiverName",
    "ReceiverCellphone",
    "ReceiverCellPhone",
    "ReceiverMobile",
    "ReceiverPhone",
    "ReceiverStoreID",
    "ReceiverStoreName",
    "ReceiverStoreAddr",
    "ReceiverStoreAddress",
    "LogisticsType",
    "LogisticsSubType",
  ];
  for (const key of keysPreferTempWhenQueryEmpty) {
    if (!(key in tempSelection)) continue;
    const qv = toNullableString(queryResult[key]);
    const tv = toNullableString(tempSelection[key]);
    if (!qv && tv) merged[key] = tempSelection[key];
  }
  return merged;
}

function shippingProfileLooksHome(
  rawLt: string | null,
  rawLst: string | null,
  order: Order,
): boolean {
  if (rawLt?.toUpperCase() === "HOME") return true;
  if (/(TCAT|POST)/i.test(rawLst ?? "")) return true;
  const c = (order.shipping_carrier ?? "").toLowerCase();
  const m = (order.shipping_method ?? "").toLowerCase();
  if (m === "home_delivery" || c === "tcat" || c === "post" || c === "ecpay_home") return true;
  return false;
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
  const addrFromReply = readReplyField(replyData, [
    "ReceiverAddress",
    "ReceiverAddressDetail",
    "ReceiverAddr",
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
    /** 宅配時不可退回訂單舊地址（常為訂閱人／會員預設），僅以綠界回傳為準；缺則 null。 */
    shippingAddress:
      addrFromReply ??
      (shippingProfileLooksHome(rawLogisticsType, rawLogisticsSubType, order)
        ? null
        : order.shipping_address),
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
  /** 宅配／收件地址（勿含門市專用欄位，避免與門市地址混淆） */
  const receiverAddress =
    readReplyField(replyData, [
      "ReceiverAddress",
      "ReceiverAddressDetail",
      "ReceiverAddr",
      "receiverAddress",
      "receiver_address",
      "receiverAddr",
    ]) ??
    (logisticsType === "HOME" ? null : order.shipping_address) ??
    null;

  /** 僅門市實體地址；與 ReceiverAddress（收件流程欄位）分開 */
  const storeAddressOnly =
    readReplyField(replyData, [
      "ReceiverStoreAddr",
      "ReceiverStoreAddress",
      "receiverStoreAddr",
      "receiverStoreAddress",
    ]) ?? null;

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
    /** 超商取貨不寫入 shipping_address，避免與宅配收件地址或門市欄位混淆 */
    shipping_address: null,
    cvs_store_id: toNullableString(replyData.ReceiverStoreID),
    cvs_store_name: toNullableString(replyData.ReceiverStoreName),
    cvs_store_address: storeAddressOnly,
    delivery_metadata: {
      type: "cvs_pickup" as const,
      cvs_subtype: logisticsSubType ?? "UNIMARTC2C",
      cvs_store_id: toNullableString(replyData.ReceiverStoreID),
      cvs_store_name: toNullableString(replyData.ReceiverStoreName),
      cvs_store_address: storeAddressOnly,
    },
  };
}

async function persistDeliveryFromReply(params: {
  supabase: ReturnType<typeof createServiceRoleClient>;
  orderId: string;
  order: Order;
  replyData: Record<string, unknown>;
  logisticsMetaPatch?: Record<string, unknown>;
  logTag: string;
}): Promise<boolean> {
  const { supabase, orderId, order, replyData, logisticsMetaPatch, logTag } = params;
  const delivery = normalizeDelivery(replyData, order);
  const nextMetadata = logisticsMetaPatch
    ? mergeOrderLogisticsV2Metadata(order, logisticsMetaPatch)
    : order.metadata;
  const { error: updateErr } = await supabase
    .from("orders")
    .update({
      shipping_carrier: delivery.shipping_carrier,
      shipping_method: delivery.shipping_method,
      recipient_name: delivery.recipient_name,
      recipient_phone: delivery.recipient_phone,
      cvs_store_id: delivery.cvs_store_id,
      cvs_store_name: delivery.cvs_store_name,
      cvs_store_address: delivery.cvs_store_address,
      shipping_address: delivery.shipping_address,
      metadata: nextMetadata,
      fulfillment_status: delivery.fulfillment_status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", orderId);
  if (updateErr) {
    console.error(`${logTag} order update failed`, {
      at: new Date().toISOString(),
      orderId,
      error: updateErr.message,
    });
    return false;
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
      console.error(`${logTag} subscription update failed`, {
        at: new Date().toISOString(),
        orderId,
        subscriptionId: order.subscription_id,
        error: subErr.message,
      });
    }
  }
  return true;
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
  const { data: orderRaw, error: orderError } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (orderError || !orderRaw) {
    return new NextResponse(redirectHtml(redirectUrl), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  const order = orderRaw as Order;

  if (!tempLogisticsId) {
    const persisted = await persistDeliveryFromReply({
      supabase,
      orderId,
      order,
      replyData: reply.data,
      logisticsMetaPatch: {
        temp_selection: reply.data,
        temp_selection_missing_id_at: new Date().toISOString(),
      },
      logTag: "[ecpay][logistics][v2][client-return][missing-temp-id]",
    });
    if (!persisted) {
      return new NextResponse(redirectHtml(redirectUrl), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    return new NextResponse(redirectHtml(withLogisticsDoneQuery(redirectUrl)), {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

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

  const { data: orderAfterTempRow } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  const orderAfterTemp = (orderAfterTempRow ?? order) as Order;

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
    const deliverySource = mergeDeliverySource(reply.data, queryData);
    const delivery = normalizeDelivery(deliverySource, orderAfterTemp);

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
        cvs_store_address: delivery.cvs_store_address,
        shipping_address: delivery.shipping_address,
        metadata: mergeOrderLogisticsV2Metadata(orderAfterTemp, logisticsV2Meta),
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
    const errText = error instanceof Error ? error.message : String(error);
    console.error("[ecpay][logistics][v2][client-return] create/query pipeline failed", {
      at: new Date().toISOString(),
      orderId,
      merchantTradeNo,
      tempLogisticsId,
      error: errText,
    });
    /**
     * 使用者在綠界選單已完成選店／填寫宅配，但 CreateByTempTrade / Query 可能回 500。
     * 仍應把 temp 內的收件資料寫入訂單並帶 logisticsDone，否則確認頁會一直顯示「未完成」與舊地址。
     */
    try {
      const delivery = normalizeDelivery(reply.data as Record<string, unknown>, orderAfterTemp);
      const partialMeta = mergeOrderLogisticsV2Metadata(orderAfterTemp, {
        pipeline_failed_at: new Date().toISOString(),
        pipeline_error: errText,
      });
      const { error: partialErr } = await supabase
        .from("orders")
        .update({
          shipping_carrier: delivery.shipping_carrier,
          shipping_method: delivery.shipping_method,
          shipment_no: null,
          tracking_number: null,
          recipient_name: delivery.recipient_name,
          recipient_phone: delivery.recipient_phone,
          cvs_store_id: delivery.cvs_store_id,
          cvs_store_name: delivery.cvs_store_name,
          cvs_store_address: delivery.cvs_store_address,
          shipping_address: delivery.shipping_address,
          metadata: partialMeta,
          fulfillment_status: delivery.fulfillment_status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);
      if (partialErr) {
        console.error("[ecpay][logistics][v2][client-return] partial persist after pipeline failure failed", {
          at: new Date().toISOString(),
          orderId,
          error: partialErr.message,
        });
        return new NextResponse(redirectHtml(redirectUrl), {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      if (orderAfterTemp.subscription_id) {
        const { data: subscriptionRow } = await supabase
          .from("subscriptions")
          .select("metadata")
          .eq("id", orderAfterTemp.subscription_id)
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
          .eq("id", orderAfterTemp.subscription_id);
        if (subErr) {
          console.error("[ecpay][logistics][v2][client-return] subscription update after partial persist failed", {
            at: new Date().toISOString(),
            orderId,
            subscriptionId: orderAfterTemp.subscription_id,
            error: subErr.message,
          });
        }
      }
      return new NextResponse(redirectHtml(withLogisticsDoneQuery(redirectUrl)), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    } catch (persistErr) {
      console.error("[ecpay][logistics][v2][client-return] partial persist exception", {
        at: new Date().toISOString(),
        orderId,
        error: persistErr instanceof Error ? persistErr.message : String(persistErr),
      });
      return new NextResponse(redirectHtml(redirectUrl), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
  }
}
