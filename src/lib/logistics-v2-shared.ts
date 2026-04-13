import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  type EcpayLogisticsSubType,
  type EcpayLogisticsType,
  normalizeEcpayLogisticsSubType,
  normalizeEcpayLogisticsType,
} from "@/lib/ecpay-logistics-codes";
import type { Order } from "@/types/database";

export function getAppUrl(): string {
  return process.env.APP_URL?.trim().replace(/\/$/, "") ?? "";
}

export async function getOrderForShipment(orderId: string): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Order | null) ?? null;
}

export function sanitizeEcpayPersonName(input: string | null | undefined, fallback: string): string {
  const cleaned = (input ?? "")
    .replace(/\s+/g, "")
    .replace(/[^A-Za-z\u4E00-\u9FFF]/g, "");
  const value = cleaned || fallback;
  return value.slice(0, 10);
}

export function sanitizeEcpayGoodsName(input: string): string {
  const cleaned = input
    .replace(/[\^'`!@#%&*+\\”"<>|_\[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  let bytes = 0;
  let result = "";
  for (const ch of cleaned) {
    const next = /[^\u0000-\u00ff]/.test(ch) ? 2 : 1;
    if (bytes + next > 50) break;
    result += ch;
    bytes += next;
  }
  return result;
}

function readLogisticsMetadata(order: Order): Record<string, unknown> | null {
  const log = order.metadata?.logistics;
  if (log == null) return null;
  if (typeof log === "string") {
    try {
      const parsed = JSON.parse(log) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof log === "object" && !Array.isArray(log)) return log as Record<string, unknown>;
  return null;
}

/**
 * 綠界物流選單已完成：`client-return` 會寫入 `ecpay_v2.temp_selection`，成功建立物流後另有
 * `create_result` / `query_result`。僅檢查 temp 易因型別／欄位差異誤判，導致又 redirect 回選單。
 */
export function hasCompletedEcpayLogisticsSelection(order: Order): boolean {
  const logistics = readLogisticsMetadata(order);
  if (!logistics) return false;
  const v2 = logistics.ecpay_v2;
  if (!v2 || typeof v2 !== "object" || Array.isArray(v2)) return false;
  const v2r = v2 as Record<string, unknown>;
  const temp = v2r.temp_selection;
  if (temp != null) {
    if (typeof temp === "object") return true;
    if (typeof temp === "string" && temp.trim().length > 0) return true;
  }
  if (v2r.create_result != null && typeof v2r.create_result === "object") return true;
  if (v2r.query_result != null && typeof v2r.query_result === "object") return true;
  return false;
}

/** 宅配：綠界 callback 後會寫入 carrier（tcat/post/ecpay_home）與收件地址。 */
export function isHomeEcpayCommittedOnOrder(order: Order): boolean {
  if (!order.shipping_address?.trim()) return false;
  const c = (order.shipping_carrier ?? "").toLowerCase();
  return c === "tcat" || c === "post" || c === "ecpay_home";
}

export function buildEcpaySelectionRedirectPath(
  orderId: string,
  logisticsTypeInput: EcpayLogisticsType | string,
  subTypeInput: EcpayLogisticsSubType | string,
  totalCents: number,
): string {
  const goodsAmount = Math.max(1, Math.round(totalCents / 100));
  const logisticsType = normalizeEcpayLogisticsType(logisticsTypeInput);
  const logisticsSubType = normalizeEcpayLogisticsSubType(subTypeInput, logisticsType);
  const sp = new URLSearchParams({
    orderId,
    method: logisticsSubType,
    goodsAmount: String(goodsAmount),
    logisticsType,
  });
  return `/api/admin/logistics/ecpay/selection?${sp.toString()}`;
}
