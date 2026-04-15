import {
  ecpayLogisticsAdminLabel,
  ecpayLogisticsLabelFromSubType,
  isEcpayCvsSubType,
  normalizeEcpayLogisticsSubType,
  normalizeEcpayLogisticsType,
  type EcpayLogisticsSubType,
  type EcpayLogisticsType,
} from "@/lib/ecpay-logistics-codes";
import type { Order } from "@/types/database";

type AnyRecord = Record<string, unknown>;

function asRecord(value: unknown): AnyRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as AnyRecord;
}

function readString(obj: unknown, key: string): string | null {
  const rec = asRecord(obj);
  if (!rec) return null;
  const raw = rec[key];
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  return text.length > 0 ? text : null;
}

function readEcpayV2(order: Order): { tempSelection: AnyRecord | null; queryResult: AnyRecord | null } {
  const metadata = asRecord(order.metadata);
  const logistics = asRecord(metadata?.logistics);
  const ecpayV2 = asRecord(logistics?.ecpay_v2);
  return {
    tempSelection: asRecord(ecpayV2?.temp_selection),
    queryResult: asRecord(ecpayV2?.query_result),
  };
}

/** 綠界 client 回傳或 query 內的宅配地址（訂單欄位尚未寫入時仍可用）。 */
function readReceiverAddressFromEcpayRecords(
  queryResult: AnyRecord | null,
  tempSelection: AnyRecord | null,
): string | null {
  return (
    readString(queryResult, "ReceiverAddress") ??
    readString(queryResult, "ReceiverAddressDetail") ??
    readString(queryResult, "ReceiverAddr") ??
    readString(tempSelection, "ReceiverAddress") ??
    readString(tempSelection, "ReceiverAddressDetail") ??
    readString(tempSelection, "ReceiverAddr")
  );
}

function readReceiverPhoneFromEcpayRecords(
  queryResult: AnyRecord | null,
  tempSelection: AnyRecord | null,
): string | null {
  const keys = [
    "ReceiverCellPhone",
    "ReceiverCellphone",
    "ReceiverMobile",
    "ReceiverPhone",
    "receiverCellPhone",
    "receiverCellphone",
    "receiverMobile",
    "receiverPhone",
  ] as const;
  for (const rec of [queryResult, tempSelection]) {
    for (const k of keys) {
      const v = readString(rec, k);
      if (v) return v;
    }
  }
  return null;
}

export type ShippingProfile = {
  logisticsType: EcpayLogisticsType | null;
  logisticsSubType: EcpayLogisticsSubType | null;
  shippingLabel: string;
  hasCvsStore: boolean;
  hasHomeAddress: boolean;
};

export type ShippingProfileInput = {
  shippingCarrier?: string | null;
  shippingMethod?: string | null;
  rawLogisticsType?: string | null;
  rawLogisticsSubType?: string | null;
  cvsStoreId?: string | null;
  shippingAddress?: string | null;
};

function inferTypeFromInput(input: ShippingProfileInput, subType: string | null): EcpayLogisticsType | null {
  const carrier = (input.shippingCarrier ?? "").toLowerCase();
  const method = (input.shippingMethod ?? "").toLowerCase();
  if (carrier === "ecpay_cvs") return "CVS";
  if (carrier === "tcat" || carrier === "post" || carrier === "ecpay_home") return "HOME";
  if (method === "home_delivery") return "HOME";
  if (isEcpayCvsSubType(method)) return "CVS";
  if (subType && /(TCAT|POST)/i.test(subType)) return "HOME";
  if (subType && isEcpayCvsSubType(subType)) return "CVS";
  return null;
}

export function deriveShippingProfileFromInput(input: ShippingProfileInput): ShippingProfile {
  const rawType = input.rawLogisticsType ?? null;
  const rawSubType = input.rawLogisticsSubType ?? input.shippingMethod ?? null;
  const logisticsType = rawType
    ? normalizeEcpayLogisticsType(rawType)
    : inferTypeFromInput(input, rawSubType);
  const logisticsSubType = logisticsType
    ? normalizeEcpayLogisticsSubType(rawSubType, logisticsType)
    : null;
  return {
    logisticsType,
    logisticsSubType,
    shippingLabel: ecpayLogisticsLabelFromSubType(logisticsSubType),
    hasCvsStore: Boolean(input.cvsStoreId && String(input.cvsStoreId).trim()),
    hasHomeAddress: Boolean(input.shippingAddress && String(input.shippingAddress).trim()),
  };
}

export function deriveShippingProfile(order: Order): ShippingProfile {
  const { tempSelection, queryResult } = readEcpayV2(order);
  const effAddr = readReceiverAddressFromEcpayRecords(queryResult, tempSelection);
  const effStoreId =
    readString(queryResult, "ReceiverStoreID") ??
    readString(tempSelection, "ReceiverStoreID") ??
    order.cvs_store_id;
  /**
   * 綠界 query_result 偶發與使用者最後選單不一致（例如回到 CVS），
   * logistics type/subtype 以 client-return 當下的 temp_selection 優先，避免誤判流程未完成。
   */
  const baseInput: ShippingProfileInput = {
    shippingCarrier: order.shipping_carrier,
    shippingMethod: order.shipping_method,
    rawLogisticsType:
      readString(tempSelection, "LogisticsType") ??
      readString(queryResult, "LogisticsType"),
    rawLogisticsSubType:
      readString(tempSelection, "LogisticsSubType") ??
      readString(queryResult, "LogisticsSubType"),
    cvsStoreId: effStoreId ?? order.cvs_store_id,
    shippingAddress: effAddr ?? order.shipping_address,
  };
  const first = deriveShippingProfileFromInput(baseInput);
  if (first.logisticsType === "CVS") {
    return deriveShippingProfileFromInput({
      ...baseInput,
      shippingAddress: null,
    });
  }
  return first;
}

/** 訂單表尚未更新時，仍可由 `metadata.logistics.ecpay_v2` 的 temp/query 讀出綠界選單結果。 */
export function effectiveLogisticsSnapshotFromOrder(order: Order): {
  shipping_address: string | null;
  cvs_store_id: string | null;
  cvs_store_name: string | null;
  cvs_store_address: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
} {
  const { tempSelection, queryResult } = readEcpayV2(order);
  const profile = deriveShippingProfile(order);
  const cvs_store_id =
    readString(queryResult, "ReceiverStoreID") ??
    readString(tempSelection, "ReceiverStoreID") ??
    order.cvs_store_id ??
    null;
  const cvs_store_name =
    readString(queryResult, "ReceiverStoreName") ??
    readString(tempSelection, "ReceiverStoreName") ??
    order.cvs_store_name ??
    null;
  const recipient_name =
    readString(queryResult, "ReceiverName") ??
    readString(tempSelection, "ReceiverName") ??
    order.recipient_name ??
    null;
  const recipient_phone =
    readReceiverPhoneFromEcpayRecords(queryResult, tempSelection) ?? order.recipient_phone ?? null;

  if (profile.logisticsType === "CVS") {
    return {
      shipping_address: null,
      cvs_store_id,
      cvs_store_name,
      cvs_store_address: null,
      recipient_name,
      recipient_phone,
    };
  }

  const shipping_address =
    readReceiverAddressFromEcpayRecords(queryResult, tempSelection) ?? order.shipping_address ?? null;
  return {
    shipping_address,
    cvs_store_id,
    cvs_store_name,
    cvs_store_address: null,
    recipient_name,
    recipient_phone,
  };
}

/** Customer-facing block aligned with subscription confirm page / docs. */
export function shippingCustomerSummaryLines(order: Order): {
  headline: string;
  body: string[];
} | null {
  const p = deriveShippingProfile(order);
  const eff = effectiveLogisticsSnapshotFromOrder(order);
  if (!p.logisticsType) return null;
  const channel = ecpayLogisticsLabelFromSubType(p.logisticsSubType);
  if (p.logisticsType === "CVS" && p.hasCvsStore) {
    const body: string[] = [];
    if (eff.cvs_store_name || eff.cvs_store_id) {
      body.push(`門市：${eff.cvs_store_name ?? "—"}（${eff.cvs_store_id ?? "—"}）`);
    }
    if (eff.recipient_name?.trim()) body.push(`收件人：${eff.recipient_name}`);
    if (eff.recipient_phone?.trim()) body.push(`電話：${eff.recipient_phone}`);
    return {
      headline: `超商取貨｜${channel}`,
      body,
    };
  }
  if (p.logisticsType === "HOME" && p.hasHomeAddress) {
    const body: string[] = [];
    if (eff.shipping_address?.trim()) body.push(`地址：${eff.shipping_address}`);
    if (eff.recipient_name?.trim()) body.push(`收件人：${eff.recipient_name}`);
    if (eff.recipient_phone?.trim()) body.push(`電話：${eff.recipient_phone}`);
    return {
      headline: `宅配到府｜${channel}`,
      body,
    };
  }
  return null;
}

/** Admin order detail — docs: ECPay CVS / 7-ELEVEN, Home Delivery / Black Cat, … */
export function shippingAdminShippingLabel(
  order: Pick<
    Order,
    "metadata" | "shipping_carrier" | "shipping_method" | "cvs_store_id" | "shipping_address"
  >,
): string {
  const p = deriveShippingProfile(order as Order);
  if (p.logisticsType)
    return ecpayLogisticsAdminLabel(p.logisticsType, p.logisticsSubType);
  return order.shipping_carrier?.trim() || "—";
}
