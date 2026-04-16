import {
  buildEcpayCheckMacDebug,
  formatEcpayTradeDate,
  generateEcpayCheckMacValue,
  generateMerchantTradeNo,
  getEcpayConfig,
  type EcpayCheckoutParams,
} from "@/lib/ecpay";
import { notifyOrderCreatedEmail, notifyOrderPendingPaymentEmail } from "@/lib/notifications";
import { getOrderEcpayMetadata, mergeOrderEcpayMetadata } from "@/lib/order-metadata";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getOrderLineSnapshots, type Order } from "@/types/database";

type OrderRow = {
  id: string;
  subscription_id?: string | null;
  user_id: string;
  status: Order["status"];
  order_status?: Order["order_status"];
  payment_status?: Order["payment_status"];
  fulfillment_status?: Order["fulfillment_status"];
  subtotal_cents?: number;
  credit_applied_cents?: number;
  total_cents: number;
  payment_amount_cents?: number;
  refunded_amount_cents?: number;
  currency: string;
  payment_method?: string | null;
  payment_provider?: string | null;
  merchant_trade_no?: string | null;
  provider_trade_no?: string | null;
  payment_requested_at?: string | null;
  paid_at?: string | null;
  payment_failed_at?: string | null;
  payment_failure_reason?: string | null;
  refunded_at?: string | null;
  shipping_carrier?: string | null;
  shipping_method?: string | null;
  shipment_no?: string | null;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  recipient_email?: string | null;
  shipping_address?: string | null;
  provider_callback_at?: string | null;
  provider_callback_status?: string | null;
  payment_attempt_count?: number;
  last_payment_attempt_at?: string | null;
  billing_period_start?: string | null;
  billing_period_end?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  delivered_at?: string | null;
  return_requested_at?: string | null;
  returned_at?: string | null;
};

export async function getOrderById(orderId: string): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as OrderRow;
  return {
    id: row.id,
    subscription_cycle_id: (data.subscription_cycle_id as string) ?? "",
    subscription_id: row.subscription_id ?? null,
    user_id: row.user_id,
    status: row.status,
    order_status: row.order_status ?? "pending_payment",
    payment_status: row.payment_status ?? "unpaid",
    fulfillment_status: row.fulfillment_status ?? "unfulfilled",
    subtotal_cents: row.subtotal_cents ?? 0,
    credit_applied_cents: row.credit_applied_cents ?? 0,
    total_cents: row.total_cents,
    payment_amount_cents: row.payment_amount_cents ?? row.total_cents,
    refunded_amount_cents: row.refunded_amount_cents ?? 0,
    currency: row.currency,
    payment_method: row.payment_method ?? null,
    payment_provider: row.payment_provider ?? null,
    merchant_trade_no: row.merchant_trade_no ?? null,
    provider_trade_no: row.provider_trade_no ?? null,
    payment_requested_at: row.payment_requested_at ?? null,
    paid_at: row.paid_at ?? null,
    payment_failed_at: row.payment_failed_at ?? null,
    payment_failure_reason: row.payment_failure_reason ?? null,
    refunded_at: row.refunded_at ?? null,
    shipping_carrier: row.shipping_carrier ?? null,
    shipping_method: row.shipping_method ?? null,
    shipment_no: row.shipment_no ?? null,
    metadata: row.metadata ?? {},
    billing_period_start: row.billing_period_start ?? null,
    billing_period_end: row.billing_period_end ?? null,
    recipient_name: row.recipient_name ?? null,
    recipient_phone: row.recipient_phone ?? null,
    recipient_email: row.recipient_email ?? null,
    shipping_address: row.shipping_address ?? null,
    cvs_store_id: (data.cvs_store_id as string | null) ?? null,
    cvs_store_name: (data.cvs_store_name as string | null) ?? null,
    cvs_store_address: (data.cvs_store_address as string | null) ?? null,
    provider_callback_at: row.provider_callback_at ?? null,
    provider_callback_status: row.provider_callback_status ?? null,
    payment_attempt_count: row.payment_attempt_count ?? 0,
    last_payment_attempt_at: row.last_payment_attempt_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    shipped_at: (data.shipped_at as string | null) ?? null,
    tracking_number: (data.tracking_number as string | null) ?? null,
    delivered_at: row.delivered_at ?? null,
    return_requested_at: row.return_requested_at ?? null,
    returned_at: row.returned_at ?? null,
  };
}

export async function getOrderByMerchantTradeNo(merchantTradeNo: string): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("merchant_trade_no", merchantTradeNo)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return getOrderById(data.id as string);
}

function getEcpayMetadata(order: Order): Record<string, unknown> {
  return getOrderEcpayMetadata(order);
}

function hasOrderSuccessEmailSent(order: Order): boolean {
  const ecpay = getEcpayMetadata(order);
  return typeof ecpay.order_email_sent_at === "string" && ecpay.order_email_sent_at.length > 0;
}

function hasPendingPaymentEmailSent(order: Order): boolean {
  const ecpay = getEcpayMetadata(order);
  return (
    typeof ecpay.pending_payment_email_sent_at === "string" && ecpay.pending_payment_email_sent_at.length > 0
  );
}

async function persistOrderSuccessEmailSent(order: Order, sentAt: string): Promise<void> {
  const supabase = createServiceRoleClient();
  const metadata = {
    ...mergeOrderEcpayMetadata(order, { order_email_sent_at: sentAt }),
  };

  const { error } = await supabase
    .from("orders")
    .update({
      metadata,
      updated_at: sentAt,
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);
}

async function persistPendingPaymentEmailSent(order: Order, sentAt: string): Promise<void> {
  const supabase = createServiceRoleClient();
  const metadata = {
    ...mergeOrderEcpayMetadata(order, { pending_payment_email_sent_at: sentAt }),
  };

  const { error } = await supabase
    .from("orders")
    .update({
      metadata,
      updated_at: sentAt,
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);
}

/**
 * Public entry-point: re-usable from any server context (e.g. payment result page).
 * Sends the order-confirmation email if the order is paid and the email hasn't been
 * sent yet.  Safe to call multiple times — the `order_email_sent_at` flag prevents
 * duplicate sends.
 */
export async function ensureOrderConfirmationEmail(orderId: string): Promise<void> {
  const order = await getOrderById(orderId);
  if (!order) return;
  if (order.payment_status !== "paid" && order.status !== "paid" && order.status !== "fulfilled") return;
  await sendPaidOrderEmailIfNeeded(order, {});
}

async function sendPaidOrderEmailIfNeeded(order: Order, payload: Record<string, string>): Promise<void> {
  if (hasOrderSuccessEmailSent(order)) return;

  try {
    await notifyOrderCreatedEmail({
      userId: order.user_id,
      order,
      lines: getOrderLineSnapshots(order),
    });

    const sentAt = new Date().toISOString();
    await persistOrderSuccessEmailSent(order, sentAt);
  } catch (notificationError) {
    console.error("[payments] paid-order email failed", {
      orderId: order.id,
      merchantTradeNo: payload.MerchantTradeNo ?? order.merchant_trade_no ?? null,
      error:
        notificationError instanceof Error ? notificationError.message : String(notificationError),
    });
  }
}

/** 非即時取號後：寄「訂單待繳費」信（與已付款確認信分開，pending_payment_email_sent_at 防重複）。 */
async function sendPendingPaymentEmailIfNeeded(order: Order): Promise<void> {
  if (hasPendingPaymentEmailSent(order)) return;
  if (order.payment_status !== "pending") return;
  const ecpay = getEcpayMetadata(order);
  const paymentInfoPayloadRaw = ecpay.payment_info_payload;
  const paymentInfoPayload =
    paymentInfoPayloadRaw && typeof paymentInfoPayloadRaw === "object" && !Array.isArray(paymentInfoPayloadRaw)
      ? Object.fromEntries(
          Object.entries(paymentInfoPayloadRaw as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")]),
        )
      : null;

  try {
    await notifyOrderPendingPaymentEmail({
      userId: order.user_id,
      order,
      lines: getOrderLineSnapshots(order),
      paymentInfoPayload,
    });

    const sentAt = new Date().toISOString();
    await persistPendingPaymentEmailSent(order, sentAt);
  } catch (notificationError) {
    console.error("[payments] pending-payment email failed", {
      orderId: order.id,
      merchantTradeNo: order.merchant_trade_no ?? null,
      error:
        notificationError instanceof Error ? notificationError.message : String(notificationError),
    });
  }
}

/** ECPay ItemName — built from order line snapshots (docs: order content summary). Max length ~200 for gateway limits. */
function orderItemName(order: Order): string {
  const lines = getOrderLineSnapshots(order);
  if (lines.length === 0) {
    const fallbackQty = 1;
    return `SubscriptionOrder x${fallbackQty}`;
  }
  const parts = lines.map((l) => `${l.name.trim()} x${l.quantity}`);
  let joined = parts.join("# ");
  const maxLen = 200;
  if (joined.length <= maxLen) return joined;
  return `${joined.slice(0, maxLen - 1)}…`;
}

export async function prepareEcpayCheckout(orderId: string, origin: string): Promise<{
  actionUrl: string;
  fields: EcpayCheckoutParams;
  order: Order;
}> {
  const order = await getOrderById(orderId);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.payment_status === "paid" || order.status === "paid" || order.status === "fulfilled") {
    throw new Error("ORDER_ALREADY_PAID");
  }
  if (order.status === "cancelled") throw new Error("ORDER_CANCELLED");
  if (order.total_cents <= 0) throw new Error("ORDER_FREE_NO_PAYMENT");

  const supabase = createServiceRoleClient();
  const config = getEcpayConfig();
  const merchantTradeNo = generateMerchantTradeNo();
  const totalAmount = Math.max(1, Math.round(order.total_cents / 100)).toString();

  const fields: EcpayCheckoutParams = {
    MerchantID: config.merchantId,
    MerchantTradeNo: merchantTradeNo,
    MerchantTradeDate: formatEcpayTradeDate(new Date()),
    PaymentType: "aio",
    TotalAmount: totalAmount,
    TradeDesc: "SubscriptionOrder",
    ItemName: orderItemName(order),
    ReturnURL: `${origin}/api/payments/ecpay/return`,
    PaymentInfoURL: `${origin}/api/payments/ecpay/payment-info`,
    // 綠界以 POST 呼叫；需 API route（RSC 頁面不支援 POST → 405）。HTML 回應可關閉金流子視窗並導回主視窗。
    OrderResultURL: `${origin}/api/payments/ecpay/order-result`,
    ChoosePayment: "ALL",
    EncryptType: "1",
  };
  fields.CheckMacValue = generateEcpayCheckMacValue(fields);
  const debug = buildEcpayCheckMacDebug(fields);
  console.info("[ecpay][checkout] payload", {
    at: new Date().toISOString(),
    orderId: order.id,
    merchantTradeNo,
    stage: process.env.ECPAY_STAGE !== "false",
    fields,
    sortedQuery: debug.sortedQuery,
    encoded: debug.encoded,
    checkMacValue: debug.checkMacValue,
  });

  const requestAt = new Date().toISOString();
  const nextMetadata = {
    ...mergeOrderEcpayMetadata(order, {
      merchant_trade_no: merchantTradeNo,
      last_checkout_at: requestAt,
    }),
  };
  const { error } = await supabase
    .from("orders")
    .update({
      metadata: nextMetadata,
      payment_method: "ecpay",
      payment_provider: "ecpay",
      merchant_trade_no: merchantTradeNo,
      payment_requested_at: requestAt,
      provider_callback_status: "pending",
      payment_attempt_count: (order.payment_attempt_count ?? 0) + 1,
      last_payment_attempt_at: requestAt,
      updated_at: requestAt,
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);
  order.metadata = nextMetadata;
  order.updated_at = requestAt;

  return { actionUrl: config.actionUrl, fields, order };
}

/** 綠界 PaymentInfoURL：非即時付款已取號、尚未入帳。 */
export async function markOrderPaymentPendingFromEcpay(payload: Record<string, string>): Promise<void> {
  const merchantTradeNo = payload.MerchantTradeNo?.trim();
  if (!merchantTradeNo) throw new Error("ECPAY_MERCHANT_TRADE_NO_MISSING");

  const order = await getOrderByMerchantTradeNo(merchantTradeNo);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.payment_status === "paid") return;

  const callbackAt = new Date().toISOString();
  const nextMetadata = {
    ...mergeOrderEcpayMetadata(order, {
      merchant_trade_no: payload.MerchantTradeNo ?? null,
      trade_no: payload.TradeNo ?? null,
      rtn_code: payload.RtnCode ?? null,
      rtn_msg: payload.RtnMsg ?? null,
      payment_info_payload: payload,
      payment_info_at: callbackAt,
    }),
  };

  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("orders")
    .update({
      order_status: "pending_payment",
      payment_status: "pending",
      payment_method: "ecpay",
      payment_provider: "ecpay",
      merchant_trade_no: payload.MerchantTradeNo ?? order.merchant_trade_no ?? null,
      provider_trade_no: payload.TradeNo ?? order.provider_trade_no ?? null,
      provider_callback_at: callbackAt,
      provider_callback_status: payload.RtnMsg ?? "payment_info",
      metadata: nextMetadata,
      updated_at: callbackAt,
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);

  const refreshed = await getOrderByMerchantTradeNo(merchantTradeNo);
  if (refreshed) {
    await sendPendingPaymentEmailIfNeeded(refreshed);
  }
}

export async function markOrderPaidFromEcpay(payload: Record<string, string>): Promise<void> {
  const merchantTradeNo = payload.MerchantTradeNo?.trim();
  if (!merchantTradeNo) throw new Error("ECPAY_MERCHANT_TRADE_NO_MISSING");

  const order = await getOrderByMerchantTradeNo(merchantTradeNo);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.status === "paid" || order.status === "fulfilled") {
    await sendPaidOrderEmailIfNeeded(order, payload);
    return;
  }

  const paidAmount = Number.parseInt(payload.TradeAmt ?? "0", 10);
  const expectedAmount = Math.round(order.total_cents / 100);
  if (!Number.isFinite(paidAmount) || paidAmount !== expectedAmount) {
    throw new Error("ECPAY_AMOUNT_MISMATCH");
  }

  const paidAt = new Date().toISOString();
  const callbackAt = new Date().toISOString();
  const nextMetadata = {
    ...mergeOrderEcpayMetadata(order, {
      merchant_trade_no: payload.MerchantTradeNo ?? null,
      trade_no: payload.TradeNo ?? null,
      rtn_code: payload.RtnCode ?? null,
      rtn_msg: payload.RtnMsg ?? null,
      payment_date: payload.PaymentDate ?? null,
      simulate_paid: payload.SimulatePaid ?? null,
      paid_at: paidAt,
      callback_payload: payload,
    }),
  };

  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("orders")
    .update({
      status: "paid",
      order_status: "processing",
      payment_status: "paid",
      payment_method: "ecpay",
      payment_provider: "ecpay",
      merchant_trade_no: payload.MerchantTradeNo ?? order.merchant_trade_no ?? null,
      provider_trade_no: payload.TradeNo ?? null,
      paid_at: paidAt,
      provider_callback_at: callbackAt,
      provider_callback_status: payload.RtnMsg ?? "1|OK",
      metadata: nextMetadata,
      updated_at: callbackAt,
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);

  await sendPaidOrderEmailIfNeeded(
    {
      ...order,
      status: "paid",
      order_status: "processing",
      payment_status: "paid",
      payment_method: "ecpay",
      payment_provider: "ecpay",
      merchant_trade_no: payload.MerchantTradeNo ?? order.merchant_trade_no ?? null,
      provider_trade_no: payload.TradeNo ?? null,
      paid_at: paidAt,
      provider_callback_at: callbackAt,
      provider_callback_status: payload.RtnMsg ?? "1|OK",
      metadata: nextMetadata,
      updated_at: callbackAt,
    },
    payload,
  );
}

export async function markOrderPaymentFailedFromEcpay(payload: Record<string, string>): Promise<void> {
  const merchantTradeNo = payload.MerchantTradeNo?.trim();
  if (!merchantTradeNo) throw new Error("ECPAY_MERCHANT_TRADE_NO_MISSING");

  const order = await getOrderByMerchantTradeNo(merchantTradeNo);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.payment_status === "paid") return;

  const nextMetadata = {
    ...mergeOrderEcpayMetadata(order, {
      merchant_trade_no: payload.MerchantTradeNo ?? order.merchant_trade_no ?? null,
      trade_no: payload.TradeNo ?? null,
      rtn_code: payload.RtnCode ?? null,
      rtn_msg: payload.RtnMsg ?? null,
      payment_date: payload.PaymentDate ?? null,
      callback_payload: payload,
      failed_at: new Date().toISOString(),
    }),
  };

  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("orders")
    .update({
      order_status: "pending_payment",
      payment_status: "failed",
      payment_method: "ecpay",
      payment_provider: "ecpay",
      merchant_trade_no: payload.MerchantTradeNo ?? order.merchant_trade_no ?? null,
      provider_trade_no: payload.TradeNo ?? order.provider_trade_no ?? null,
      payment_failed_at: new Date().toISOString(),
      payment_failure_reason: payload.RtnMsg ?? "付款失敗",
      provider_callback_at: new Date().toISOString(),
      provider_callback_status: payload.RtnMsg ?? payload.RtnCode ?? "failed",
      metadata: nextMetadata,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);
}
