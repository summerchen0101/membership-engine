import {
  formatEcpayTradeDate,
  generateEcpayCheckMacValue,
  generateMerchantTradeNo,
  getEcpayConfig,
  type EcpayCheckoutParams,
} from "@/lib/ecpay";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getOrderLineSnapshots, type Order } from "@/types/database";

type OrderRow = {
  id: string;
  user_id: string;
  status: Order["status"];
  total_cents: number;
  currency: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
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
    user_id: row.user_id,
    status: row.status,
    subtotal_cents: data.subtotal_cents as number,
    credit_applied_cents: data.credit_applied_cents as number,
    total_cents: row.total_cents,
    currency: row.currency,
    metadata: row.metadata ?? {},
    created_at: row.created_at,
    updated_at: row.updated_at,
    shipped_at: (data.shipped_at as string | null) ?? null,
    tracking_number: (data.tracking_number as string | null) ?? null,
  };
}

function orderItemName(order: Order): string {
  const raw = getOrderLineSnapshots(order)
    .map((line) => `${line.name}x${line.quantity}`)
    .join("#");
  return (raw || "Nuts and Co Order").slice(0, 390);
}

export async function prepareEcpayCheckout(orderId: string, origin: string): Promise<{
  actionUrl: string;
  fields: EcpayCheckoutParams;
  order: Order;
}> {
  const order = await getOrderById(orderId);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.status === "paid" || order.status === "fulfilled") throw new Error("ORDER_ALREADY_PAID");
  if (order.status === "cancelled") throw new Error("ORDER_CANCELLED");
  if (order.total_cents <= 0) throw new Error("ORDER_FREE_NO_PAYMENT");

  const supabase = createServiceRoleClient();
  const config = getEcpayConfig();
  const existingMerchantTradeNo =
    typeof order.metadata?.ecpay === "object" &&
    order.metadata.ecpay &&
    typeof (order.metadata.ecpay as Record<string, unknown>).merchant_trade_no === "string"
      ? ((order.metadata.ecpay as Record<string, unknown>).merchant_trade_no as string)
      : null;
  const merchantTradeNo = existingMerchantTradeNo ?? generateMerchantTradeNo();
  const totalAmount = Math.max(1, Math.round(order.total_cents / 100)).toString();

  const fields: EcpayCheckoutParams = {
    MerchantID: config.merchantId,
    MerchantTradeNo: merchantTradeNo,
    MerchantTradeDate: formatEcpayTradeDate(new Date()),
    PaymentType: "aio",
    TotalAmount: totalAmount,
    TradeDesc: "Nuts and Co subscription order",
    ItemName: orderItemName(order),
    ReturnURL: `${origin}/api/payments/ecpay/return`,
    ClientBackURL: `${origin}/payment/result?orderId=${encodeURIComponent(order.id)}`,
    ChoosePayment: "ALL",
    EncryptType: "1",
    NeedExtraPaidInfo: "Y",
    CustomField1: order.id,
  };
  fields.CheckMacValue = generateEcpayCheckMacValue(fields);

  if (!existingMerchantTradeNo) {
    const nextMetadata = {
      ...(order.metadata ?? {}),
      ecpay: {
        merchant_trade_no: merchantTradeNo,
        last_checkout_at: new Date().toISOString(),
      },
    };
    const { error } = await supabase
      .from("orders")
      .update({ metadata: nextMetadata, updated_at: new Date().toISOString() })
      .eq("id", order.id);
    if (error) throw new Error(error.message);
    order.metadata = nextMetadata;
    order.updated_at = new Date().toISOString();
  }

  return { actionUrl: config.actionUrl, fields, order };
}

export async function markOrderPaidFromEcpay(payload: Record<string, string>): Promise<void> {
  const orderId = payload.CustomField1;
  if (!orderId) throw new Error("ECPAY_ORDER_ID_MISSING");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.status === "paid" || order.status === "fulfilled") return;

  const paidAmount = Number.parseInt(payload.TradeAmt ?? "0", 10);
  const expectedAmount = Math.round(order.total_cents / 100);
  if (!Number.isFinite(paidAmount) || paidAmount !== expectedAmount) {
    throw new Error("ECPAY_AMOUNT_MISMATCH");
  }

  const nextMetadata = {
    ...(order.metadata ?? {}),
    ecpay: {
      ...(typeof order.metadata?.ecpay === "object" && order.metadata.ecpay ? (order.metadata.ecpay as Record<string, unknown>) : {}),
      merchant_trade_no: payload.MerchantTradeNo ?? null,
      trade_no: payload.TradeNo ?? null,
      rtn_code: payload.RtnCode ?? null,
      rtn_msg: payload.RtnMsg ?? null,
      payment_date: payload.PaymentDate ?? null,
      simulate_paid: payload.SimulatePaid ?? null,
      paid_at: new Date().toISOString(),
      callback_payload: payload,
    },
  };

  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("orders")
    .update({
      status: "paid",
      metadata: nextMetadata,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);
  if (error) throw new Error(error.message);
}
