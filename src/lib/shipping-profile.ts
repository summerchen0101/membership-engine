import {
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
  return deriveShippingProfileFromInput({
    shippingCarrier: order.shipping_carrier,
    shippingMethod: order.shipping_method,
    rawLogisticsType:
      readString(queryResult, "LogisticsType") ??
      readString(tempSelection, "LogisticsType"),
    rawLogisticsSubType:
      readString(queryResult, "LogisticsSubType") ??
      readString(tempSelection, "LogisticsSubType"),
    cvsStoreId: order.cvs_store_id,
    shippingAddress: order.shipping_address,
  });
}
