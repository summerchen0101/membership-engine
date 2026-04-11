/**
 * 前台與後台共用的中文顯示（狀態、週期等）。資料仍存英文列舉值。
 */
import type { BillingInterval } from "@/types/database";

/** 訂閱狀態（資料庫列舉值 → 介面用語） */
const SUBSCRIPTION_STATUS: Record<string, string> = {
  active: "訂閱中",
  paused: "已暫停",
  cancelled: "已取消",
};

/** 訂單狀態 */
const ORDER_STATUS: Record<string, string> = {
  draft: "草稿",
  paid: "已付款",
  fulfilled: "已完成",
  cancelled: "已取消",
};

const ORDER_OPERATIONAL_STATUS: Record<string, string> = {
  pending_payment: "待付款",
  paid: "已付款",
  processing: "處理中",
  completed: "已完成",
  cancelled: "已取消",
  refunded: "已退款",
};

const PAYMENT_STATUS: Record<string, string> = {
  unpaid: "未付款",
  pending: "付款處理中",
  paid: "已付款",
  failed: "付款失敗",
  refunded: "已退款",
  partially_refunded: "部分退款",
};

const FULFILLMENT_STATUS: Record<string, string> = {
  unfulfilled: "未出貨",
  packing: "備貨中",
  shipped: "已出貨",
  delivered: "已送達",
  returned: "已退回",
};

/** 帳務週期狀態 */
const CYCLE_STATUS: Record<string, string> = {
  pending: "待確認",
  confirmed: "已確認",
  auto_confirmed: "自動確認",
  billed: "已出帳",
  skipped: "已略過",
};

export function subscriptionStatusLabel(status: string): string {
  return SUBSCRIPTION_STATUS[status] ?? status;
}

export function orderStatusLabel(status: string): string {
  return ORDER_STATUS[status] ?? status;
}

export function orderOperationalStatusLabel(status: string): string {
  return ORDER_OPERATIONAL_STATUS[status] ?? status;
}

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS[status] ?? status;
}

export function fulfillmentStatusLabel(status: string): string {
  return FULFILLMENT_STATUS[status] ?? status;
}

export function cycleStatusLabel(status: string): string {
  return CYCLE_STATUS[status] ?? status;
}

export function billingIntervalLabel(interval: BillingInterval | string): string {
  if (interval === "month") return "每月";
  if (interval === "year") return "每年";
  return String(interval);
}

/** 方案卡片／列表用：每月配送數量說明 */
export function planPacksSubtitle(plan: { metadata?: Record<string, unknown>; billing_interval: string }): string {
  const n = plan.metadata?.packs_per_month;
  if (typeof n === "number" && n > 0) return `每月配送數量（${n} 包）`;
  return billingIntervalLabel(plan.billing_interval);
}
