import { deriveShippingProfileFromInput } from "@/lib/shipping-profile";
import { normalizeEcpayLogisticsSubType } from "@/lib/ecpay-logistics-codes";
import type { GetSubscriptionConfirmResponse } from "@/types/api";

export type ConfirmedSummary = {
  planName: string;
  planPriceCents: number;
  currency: string;
  addons: { name: string; quantity: number; subtotal: number }[];
  creditAppliedCents: number;
  totalCents: number;
  orderId?: string;
  paymentRequired?: boolean;
  shippingMethod?: string | null;
  shippingCarrier?: string | null;
  logisticsSubtype?: string | null;
  logisticsType?: string | null;
  cvsStoreId?: string | null;
  cvsStoreName?: string | null;
  cvsStoreAddress?: string | null;
  shippingAddress?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  preferredCvsSubtype?: string | null;
  subscriberName?: string | null;
  subscriberPhone?: string | null;
  subscriberEmail?: string | null;
};

export type OrderSummaryResponse = {
  id: string;
  currency: string;
  total_cents: number;
  payment_status: string;
  payment_required: boolean;
  plan_name: string;
  plan_price_cents: number;
  addons: { name: string; quantity: number; subtotal: number }[];
  credit_applied_cents: number;
  shipping_method: string | null;
  shipping_carrier: string | null;
  logistics_subtype?: string | null;
  logistics_type?: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  shipping_address: string | null;
  cvs_store_id: string | null;
  cvs_store_name: string | null;
  cvs_store_address: string | null;
  preferred_cvs_subtype: string | null;
  subscriber_name?: string | null;
  subscriber_phone?: string | null;
  subscriber_email?: string | null;
};

export function mapOrderSummaryToConfirmed(
  json: OrderSummaryResponse,
): ConfirmedSummary {
  return {
    planName: json.plan_name,
    planPriceCents: json.plan_price_cents,
    currency: json.currency,
    addons: json.addons,
    creditAppliedCents: json.credit_applied_cents,
    totalCents: json.total_cents,
    orderId: json.id,
    paymentRequired: json.payment_required,
    shippingMethod: json.shipping_method,
    shippingCarrier: json.shipping_carrier,
    logisticsSubtype: json.logistics_subtype ?? null,
    logisticsType: json.logistics_type ?? null,
    cvsStoreId: json.cvs_store_id,
    cvsStoreName: json.cvs_store_name,
    cvsStoreAddress: json.cvs_store_address,
    shippingAddress: json.shipping_address,
    recipientName: json.recipient_name,
    recipientPhone: json.recipient_phone,
    preferredCvsSubtype: json.preferred_cvs_subtype,
    subscriberName: json.subscriber_name ?? null,
    subscriberPhone: json.subscriber_phone ?? null,
    subscriberEmail: json.subscriber_email ?? null,
  };
}

export function logisticsLabel(summary: ConfirmedSummary): string {
  return deriveShippingProfileFromInput({
    shippingCarrier: summary.shippingCarrier,
    shippingMethod: summary.shippingMethod,
    rawLogisticsType: summary.logisticsType,
    rawLogisticsSubType:
      summary.logisticsSubtype ?? summary.preferredCvsSubtype,
    cvsStoreId: summary.cvsStoreId,
    shippingAddress: summary.shippingAddress,
  }).shippingLabel;
}

export function shippingProfileOf(summary: ConfirmedSummary) {
  return deriveShippingProfileFromInput({
    shippingCarrier: summary.shippingCarrier,
    shippingMethod: summary.shippingMethod,
    rawLogisticsType: summary.logisticsType,
    rawLogisticsSubType:
      summary.logisticsSubtype ?? summary.preferredCvsSubtype,
    cvsStoreId: summary.cvsStoreId,
    shippingAddress: summary.shippingAddress,
  });
}

export function logisticsTypeCustomerLabel(summary: ConfirmedSummary): string {
  const p = shippingProfileOf(summary);
  if (p.logisticsType === "CVS") return "超商取貨";
  if (p.logisticsType === "HOME") return "宅配到府";
  return "—";
}

export function logisticsSubtypeCustomerLabel(
  summary: ConfirmedSummary,
  logisticsComplete: boolean,
): string {
  const t = logisticsLabel(summary);
  if (t !== "—") return t;
  return logisticsComplete ? "—" : "尚未於綠界完成設定";
}

/** 首購綠界流程：超商須有店號；宅配須有綠界回填的收件地址。 */
export function subscriptionFlowLogisticsComplete(
  summary: ConfirmedSummary,
): boolean {
  const profile = shippingProfileOf(summary);
  if (profile.hasCvsStore) return true;
  if (profile.logisticsType === "CVS") return false;
  return profile.hasHomeAddress;
}

export function ecpayRetrySelectionParams(summary: ConfirmedSummary): {
  logisticsType: "CVS" | "HOME";
  method: string;
} {
  const profile = shippingProfileOf(summary);
  const cvsHint =
    profile.logisticsType === "CVS" ||
    Boolean(summary.preferredCvsSubtype?.trim()) ||
    Boolean(summary.cvsStoreId?.trim()) ||
    /C2C|UNIMART|FAMI|OKMART|HILIFE|CVS/i.test(summary.shippingMethod ?? "");
  if (cvsHint) {
    const logisticsType = "CVS" as const;
    return {
      logisticsType,
      method: normalizeEcpayLogisticsSubType(
        summary.preferredCvsSubtype,
        logisticsType,
      ),
    };
  }
  const logisticsType = "HOME" as const;
  return {
    logisticsType,
    method: normalizeEcpayLogisticsSubType(
      summary.logisticsSubtype,
      logisticsType,
    ),
  };
}

export function subscriptionIsCvsPickup(
  data: GetSubscriptionConfirmResponse,
): boolean {
  const d = data.subscription.metadata?.delivery;
  return !!(
    d &&
    typeof d === "object" &&
    (d as Record<string, unknown>).type === "cvs_pickup"
  );
}

export function ecpayCvsMethodFromSubscription(
  data: GetSubscriptionConfirmResponse,
): string {
  const d = data.subscription.metadata?.delivery;
  const logisticsType = "CVS" as const;
  if (!d || typeof d !== "object")
    return normalizeEcpayLogisticsSubType(null, logisticsType);
  const st = (d as Record<string, unknown>).cvs_subtype;
  return normalizeEcpayLogisticsSubType(
    typeof st === "string" ? st : null,
    logisticsType,
  );
}

export function ecpayHomeMethodFromSubscription(
  data: GetSubscriptionConfirmResponse,
): string {
  const d = data.subscription.metadata?.delivery;
  const logisticsType = "HOME" as const;
  if (!d || typeof d !== "object")
    return normalizeEcpayLogisticsSubType(null, logisticsType);
  const rec = d as Record<string, unknown>;
  const hm = rec.home_subtype ?? rec.carrier_subtype;
  return normalizeEcpayLogisticsSubType(
    typeof hm === "string" ? hm : null,
    logisticsType,
  );
}
