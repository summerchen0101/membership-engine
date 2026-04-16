"use client";

import { billingIntervalLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import { centsToYuanInputValue, yuanToCents } from "@/lib/twd-money";
import { addonUnitPriceCents } from "@/lib/product-pricing";
import { buildEcpaySelectionRedirectPath } from "@/lib/logistics-v2-shared";
import { deriveShippingProfileFromInput } from "@/lib/shipping-profile";
import { normalizeEcpayLogisticsSubType } from "@/lib/ecpay-logistics-codes";
import { ECPAY_POPUP_FEATURES, ECPAY_POPUP_NAME } from "@/lib/ecpay-popup";
import type { GetSubscriptionConfirmResponse } from "@/types/api";
import type { Product } from "@/types/database";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

function listPriceCents(p: Product): number | null {
  const raw = p.metadata?.list_price_cents;
  return typeof raw === "number" && raw > 0 ? raw : null;
}

type ConfirmedSummary = {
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
  /** Raw LogisticsType from ECPay: "CVS" | "HOME" — canonical source for CVS vs 宅配 display */
  logisticsType?: string | null;
  cvsStoreId?: string | null;
  cvsStoreName?: string | null;
  cvsStoreAddress?: string | null;
  shippingAddress?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  preferredCvsSubtype?: string | null;
  /** 訂閱人姓名 */
  subscriberName?: string | null;
  /** 訂閱人電話 */
  subscriberPhone?: string | null;
  /** 訂閱人電子郵件 */
  subscriberEmail?: string | null;
};

type OrderSummaryResponse = {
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
  /** Raw LogisticsType from ECPay: "CVS" | "HOME" */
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

function logisticsLabel(summary: ConfirmedSummary): string {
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

function logisticsTypeCustomerLabel(summary: ConfirmedSummary): string {
  const p = shippingProfileOf(summary);
  if (p.logisticsType === "CVS") return "超商取貨";
  if (p.logisticsType === "HOME") return "宅配到府";
  return "—";
}

function logisticsSubtypeCustomerLabel(
  summary: ConfirmedSummary,
  logisticsComplete: boolean,
): string {
  const t = logisticsLabel(summary);
  if (t !== "—") return t;
  return logisticsComplete ? "—" : "尚未於綠界完成設定";
}

function shippingProfileOf(summary: ConfirmedSummary) {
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

/** 首購綠界流程：超商須有店號；宅配須有綠界回填的收件地址。 */
function subscriptionFlowLogisticsComplete(summary: ConfirmedSummary): boolean {
  const profile = shippingProfileOf(summary);
  if (profile.hasCvsStore) return true;
  if (profile.logisticsType === "CVS") return false;
  return profile.hasHomeAddress;
}

function ecpayRetrySelectionParams(summary: ConfirmedSummary): {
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

function subscriptionIsCvsPickup(
  data: GetSubscriptionConfirmResponse,
): boolean {
  const d = data.subscription.metadata?.delivery;
  return !!(
    d &&
    typeof d === "object" &&
    (d as Record<string, unknown>).type === "cvs_pickup"
  );
}

function ecpayCvsMethodFromSubscription(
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

function ecpayHomeMethodFromSubscription(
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

function EcpayWaitingOverlay({
  open,
  onDismiss,
}: {
  open: boolean;
  onDismiss?: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black/45 px-6 backdrop-blur-sm"
      role="status"
      aria-live="polite"
      aria-label="綠界處理中">
      <div className="max-w-sm rounded-[24px] border border-white/80 bg-white p-8 text-center shadow-[0_24px_60px_rgba(36,26,77,0.18)]">
        <p className="text-lg font-black tracking-[-0.02em] text-zinc-900">
          已開啟綠界視窗
        </p>
        <p className="mt-3 text-sm leading-7 text-zinc-600">
          請在新視窗完成選店、填寫宅配或付款。完成後該視窗會自動關閉，本頁會顯示下一步。
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          若已關閉綠界視窗但畫面未更新，請按下方重新整理。
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#ded4c7] bg-[#faf7f2] px-6 text-sm font-bold text-zinc-800 transition hover:bg-zinc-100">
            重新整理此頁
          </button>
          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
              關閉遮罩，繼續此頁
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** 綠界物流返回後：詳盡明細 + 訂閱人／收件人 + 前往付款 */
function SubscriptionStep3ReviewView({
  summary,
  openEcpayInPopup,
  ecpayWaiting,
  dismissEcpayOverlay,
}: {
  summary: ConfirmedSummary;
  openEcpayInPopup: (path: string) => void;
  ecpayWaiting: boolean;
  dismissEcpayOverlay: () => void;
}) {
  const needsPayment = summary.paymentRequired && summary.orderId;
  const logisticsSelected = subscriptionFlowLogisticsComplete(summary);
  const readyToPay = needsPayment && logisticsSelected;

  return (
    <>
      <div className="relative mx-auto flex max-w-[840px] flex-col gap-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
            步驟 3／訂購確認
          </p>
          <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
            訂購確認
          </h1>
          <p className="text-base leading-8 text-zinc-500">
            請確認以下訂購內容、訂閱人與收件人資訊無誤；確認後請點「下一步：前往付款」於綠界完成付款。
          </p>
        </header>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
            訂購明細
          </h2>
          <div className="mt-5 space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-[20px] bg-[#faf7f2] px-5 py-4">
              <div>
                <p className="text-sm font-bold text-zinc-900">
                  {summary.planName}
                </p>
                <p className="mt-1 text-sm text-zinc-500">方案</p>
              </div>
              <p className="text-sm font-bold text-zinc-900">
                {formatMoney(summary.planPriceCents, summary.currency)}
              </p>
            </div>
            {summary.addons.map((addon, index) => (
              <div
                key={`${addon.name}-${index}`}
                className="flex items-start justify-between gap-4 rounded-[20px] border border-[#eee5da] px-5 py-4">
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    {addon.name}
                  </p>
                  <p className="mt-1 text-sm text-zinc-500">
                    數量 {addon.quantity}
                  </p>
                </div>
                <p className="text-sm font-bold text-zinc-900">
                  {formatMoney(addon.subtotal, summary.currency)}
                </p>
              </div>
            ))}
            {summary.creditAppliedCents > 0 ? (
              <div className="flex items-center justify-between rounded-[20px] border border-emerald-100 bg-emerald-50 px-5 py-4">
                <span className="text-sm font-semibold text-emerald-800">
                  購物金折抵
                </span>
                <span className="text-sm font-bold text-emerald-800">
                  - {formatMoney(summary.creditAppliedCents, summary.currency)}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between rounded-[22px] bg-[#f6f1ff] px-5 py-5">
              <span className="text-base font-semibold text-zinc-700">
                總金額
              </span>
              <span className="text-[1.45rem] font-black tracking-[-0.03em] text-[#6351dc]">
                {formatMoney(summary.totalCents, summary.currency)}
              </span>
            </div>
          </div>
        </section>

        {(summary.subscriberName ||
          summary.subscriberPhone ||
          summary.subscriberEmail) && (
          <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
            <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
              訂閱人資訊
            </h2>
            <div className="mt-4 space-y-1 rounded-[20px] bg-[#faf7f2] px-5 py-4 text-sm text-zinc-600">
              {summary.subscriberName ? (
                <p>
                  <span className="font-semibold text-zinc-900">姓名：</span>
                  {summary.subscriberName}
                </p>
              ) : null}
              {summary.subscriberPhone ? (
                <p>
                  <span className="font-semibold text-zinc-900">手機：</span>
                  {summary.subscriberPhone}
                </p>
              ) : null}
              {summary.subscriberEmail ? (
                <p>
                  <span className="font-semibold text-zinc-900">
                    電子郵件：
                  </span>
                  {summary.subscriberEmail}
                </p>
              ) : null}
            </div>
          </section>
        )}

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
            配送與收件
          </h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-[20px] bg-[#faf7f2] px-5 py-4 text-zinc-600">
              <div className="space-y-1 border-b border-dashed border-[#e8e0d5] pb-3">
                <p>
                  <span className="font-semibold text-zinc-900">
                    物流類型：
                  </span>
                  {logisticsTypeCustomerLabel(summary)}
                </p>
                <p>
                  <span className="font-semibold text-zinc-900">
                    物流子類型：
                  </span>
                  {logisticsSubtypeCustomerLabel(summary, logisticsSelected)}
                </p>
              </div>
              <div className="space-y-1 pt-3">
                <p>
                  <span className="font-semibold text-zinc-900">收件人：</span>
                  {summary.recipientName ?? "—"}
                </p>
                <p>
                  <span className="font-semibold text-zinc-900">電話：</span>
                  {summary.recipientPhone ?? "—"}
                </p>
                {!logisticsSelected ? (
                  <p className="pt-1 font-bold text-amber-900">
                    尚未完成收件方式設定（請於綠界選擇超商或填寫宅配）。
                  </p>
                ) : summary.cvsStoreId?.trim() ? (
                  <div className="space-y-1 pt-1">
                    <p>
                      <span className="font-semibold text-zinc-900">
                        門市：
                      </span>
                      {summary.cvsStoreName ?? "—"}（{summary.cvsStoreId}）
                    </p>
                  </div>
                ) : summary.shippingAddress?.trim() ? (
                  <p className="pt-1">
                    <span className="font-semibold text-zinc-900">地址：</span>
                    {summary.shippingAddress}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {needsPayment && !logisticsSelected ? (
          <div className="rounded-[24px] border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            <p className="font-semibold">請先完成收件方式（超商或宅配）。</p>
            <button
              type="button"
              disabled={!summary.orderId}
              onClick={() => {
                if (!summary.orderId) return;
                const p = ecpayRetrySelectionParams(summary);
                openEcpayInPopup(
                  buildEcpaySelectionRedirectPath(
                    summary.orderId,
                    p.logisticsType,
                    p.method,
                    summary.totalCents,
                  ),
                );
              }}
              className="mt-3 inline-flex items-center rounded-full bg-[#6351dc] px-4 py-2 font-semibold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] disabled:cursor-not-allowed disabled:opacity-50">
              前往綠界設定收件方式
            </button>
          </div>
        ) : null}

        {readyToPay ? (
          <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
            <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
              付款
            </h2>
            <div className="mt-4">
              <button
                type="button"
                onClick={() =>
                  openEcpayInPopup(
                    `/api/payments/ecpay/checkout?orderId=${encodeURIComponent(summary.orderId!)}`,
                  )
                }
                className="inline-flex w-full items-center justify-center rounded-full bg-[#6351dc] px-6 py-4 text-base font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] sm:w-auto">
                下一步：前往付款
              </button>
            </div>
          </section>
        ) : null}

        {!needsPayment ? (
          <p className="rounded-[24px] border border-emerald-100 bg-emerald-50 px-5 py-4 text-sm text-emerald-900">
            本期無需線上付款，訂單已成立。我們會寄送確認信到你的信箱。
          </p>
        ) : null}

        <div className="flex">
          <Link
            href="/subscribe"
            className="inline-flex h-13 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50">
            回首頁
          </Link>
        </div>
      </div>
      <EcpayWaitingOverlay
        open={ecpayWaiting}
        onDismiss={dismissEcpayOverlay}
      />
    </>
  );
}

export function SubscriptionConfirmClient({
  subscriptionId,
  orderId,
  orderLandingPhase,
  initialOrderSummary,
  stripLogisticsDoneFromUrl = false,
}: {
  subscriptionId: string;
  orderId: string;
  orderLandingPhase: "review_pay" | "complete" | null;
  initialOrderSummary:
    | (OrderSummaryResponse & { error?: undefined })
    | { error: string }
    | null;
  /** 綠界 popup 回傳後 URL 可能帶 logisticsDone / paidReturn；自網址列移除避免重複處理。 */
  stripLogisticsDoneFromUrl?: boolean;
}) {
  const [data, setData] = useState<GetSubscriptionConfirmResponse | null>(null);
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [requestedAddonCreditCents, setRequestedAddonCreditCents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedSummary, setConfirmedSummary] =
    useState<ConfirmedSummary | null>(null);
  const [subscriberName, setSubscriberName] = useState("");
  const [subscriberPhone, setSubscriberPhone] = useState("");
  const [recipientSameAsSubscriber, setRecipientSameAsSubscriber] =
    useState(true);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [ecpayWaiting, setEcpayWaiting] = useState(false);
  const ecpayPopupPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const router = useRouter();
  const effectiveOrderId = orderId || data?.order_id || "";

  const clearEcpayPopupPoll = useCallback(() => {
    if (ecpayPopupPollRef.current) {
      clearInterval(ecpayPopupPollRef.current);
      ecpayPopupPollRef.current = null;
    }
  }, []);

  const dismissEcpayWaiting = useCallback(() => {
    clearEcpayPopupPoll();
    setEcpayWaiting(false);
  }, [clearEcpayPopupPoll]);

  const openEcpayInPopup = useCallback(
    (path: string) => {
      const url =
        path.startsWith("http://") || path.startsWith("https://")
          ? path
          : `${window.location.origin}${path.startsWith("/") ? path : `/${path}`}`;
      const w = window.open(url, ECPAY_POPUP_NAME, ECPAY_POPUP_FEATURES);
      if (!w) {
        window.location.assign(url);
        return;
      }
      setEcpayWaiting(true);
      clearEcpayPopupPoll();
      ecpayPopupPollRef.current = setInterval(() => {
        try {
          if (w.closed) {
            clearEcpayPopupPoll();
            setEcpayWaiting(false);
          }
        } catch {
          clearEcpayPopupPoll();
          setEcpayWaiting(false);
        }
      }, 450);
    },
    [clearEcpayPopupPoll],
  );

  useEffect(() => () => clearEcpayPopupPoll(), [clearEcpayPopupPoll]);

  useEffect(() => {
    if (!stripLogisticsDoneFromUrl || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has("logisticsDone")) {
      url.searchParams.delete("logisticsDone");
      changed = true;
    }
    if (url.searchParams.has("paidReturn")) {
      url.searchParams.delete("paidReturn");
      changed = true;
    }
    if (!changed) return;
    const q = url.searchParams.toString();
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${q ? `?${q}` : ""}${url.hash}`,
    );
  }, [stripLogisticsDoneFromUrl]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/subscription/confirm?subscription_id=${encodeURIComponent(subscriptionId)}`,
      );
      if (!res.ok) throw new Error(await res.text());
      const json = (await res.json()) as GetSubscriptionConfirmResponse;
      setData(json);
      // pre-fill 訂閱人欄位（只在使用者尚未手動填寫時）
      if (json.user_display_name)
        setSubscriberName((prev) => prev || json.user_display_name!);
      if (json.user_phone)
        setSubscriberPhone((prev) => prev || json.user_phone!);
      const qty: Record<string, number> = {};
      for (const p of json.addon_products) {
        qty[p.id] = 0;
      }
      let totalRequestedCredit = 0;
      for (const row of json.existing_addons) {
        qty[row.product_id] = row.quantity;
        totalRequestedCredit += row.credit_used_cents;
      }
      setAddonQty(qty);
      const hasAddonQty = Object.values(qty).some((q) => q > 0);
      setRequestedAddonCreditCents(hasAddonQty ? totalRequestedCredit : 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "載入失敗");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    if (orderLandingPhase) {
      setLoading(false);
      return;
    }
    if (orderId) {
      setLoading(false);
      return;
    }
    void load();
  }, [load, orderId, orderLandingPhase]);

  /** 訂單已開立且週期已非 pending 時，網址若僅有 subscription，會卡在唯讀步驟 2；導向含 orderId 以進入付款／收件流程。 */
  useEffect(() => {
    if (orderLandingPhase) return;
    if (orderId?.trim()) return;
    const oid = data?.order_id?.trim();
    if (!oid || !data) return;
    const st = (data.cycle?.status ?? "").toString().trim().toLowerCase();
    if (st === "pending") return;
    const sid = subscriptionId.trim() || data.subscription.id;
    router.replace(
      `/subscription/shipping?subscription_id=${encodeURIComponent(sid)}&orderId=${encodeURIComponent(oid)}`,
    );
  }, [data, orderId, orderLandingPhase, router, subscriptionId]);

  useEffect(() => {
    if (initialOrderSummary && "error" in initialOrderSummary) {
      setError(initialOrderSummary.error ?? "發生錯誤");
      setLoading(false);
    }
  }, [initialOrderSummary]);

  useEffect(() => {
    if (orderLandingPhase !== "review_pay" || !orderId) return;
    if (confirmedSummary) return;
    let cancelled = false;
    (async () => {
      setSummaryLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/summary`,
        );
        if (!res.ok) throw new Error(await res.text());
        const json = (await res.json()) as OrderSummaryResponse;
        if (cancelled) return;
        setConfirmedSummary({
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
        });
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "訂單摘要載入失敗");
      } finally {
        if (!cancelled) setSummaryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, orderLandingPhase, confirmedSummary]);

  useEffect(() => {
    if (orderLandingPhase) return;
    if (orderId) return;
    if (!effectiveOrderId || confirmedSummary) return;
    if (initialOrderSummary && "error" in initialOrderSummary) return;
    let cancelled = false;
    (async () => {
      setSummaryLoading(true);
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(effectiveOrderId)}/summary`,
        );
        if (!res.ok) throw new Error(await res.text());
        const json = (await res.json()) as OrderSummaryResponse;
        if (cancelled) return;
        setConfirmedSummary({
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
        });
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "訂單摘要載入失敗");
      } finally {
        if (!cancelled) setSummaryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    effectiveOrderId,
    confirmedSummary,
    initialOrderSummary,
    orderId,
    orderLandingPhase,
  ]);

  const planCurrency = data?.plan.currency ?? "TWD";
  const available = data?.available_credit_cents ?? 0;
  const cycle = data?.cycle;
  const cycleStatusNorm = (cycle?.status ?? "").toString().trim().toLowerCase();
  const canEdit = cycleStatusNorm === "pending";

  const addonPreviewTotal = useMemo(() => {
    if (!data) return 0;
    let sum = 0;
    for (const p of data.addon_products) {
      const q = addonQty[p.id] ?? 0;
      sum += addonUnitPriceCents(p) * q;
    }
    return sum;
  }, [data, addonQty]);

  const addonGroups = useMemo(() => {
    if (!data) return [];
    const m = new Map<
      string,
      { key: string; title: string; sort: number; items: Product[] }
    >();
    for (const p of data.addon_products) {
      const cat = p.category;
      const key = cat?.id ?? "__uncat__";
      const title = cat?.name ?? "未分類";
      const sort = cat?.sort_order ?? 9999;
      if (!m.has(key)) m.set(key, { key, title, sort, items: [] });
      m.get(key)!.items.push(p);
    }
    return [...m.values()].sort(
      (a, b) => a.sort - b.sort || a.title.localeCompare(b.title),
    );
  }, [data]);

  const addonCurrency = data?.addon_products[0]?.currency ?? "TWD";
  const selectedAddonLines = useMemo(() => {
    if (!data) return [];
    let remainingCredit = Math.max(0, requestedAddonCreditCents);
    return data.addon_products
      .map((product) => {
        const quantity = addonQty[product.id] ?? 0;
        if (quantity <= 0) return null;
        const unit = addonUnitPriceCents(product);
        const subtotal = unit * quantity;
        const credit = Math.min(remainingCredit, subtotal);
        remainingCredit -= credit;
        return { product, quantity, subtotal, credit };
      })
      .filter((row): row is NonNullable<typeof row> => row != null);
  }, [data, addonQty, requestedAddonCreditCents]);
  const totalCreditRequested = useMemo(
    () => selectedAddonLines.reduce((sum, line) => sum + line.credit, 0),
    [selectedAddonLines],
  );
  const planSubtotal = data?.plan.price_cents ?? 0;
  const orderTotal = Math.max(
    0,
    planSubtotal + addonPreviewTotal - totalCreditRequested,
  );
  const maxAddonCreditAllowed = Math.min(available, addonPreviewTotal);
  const creditBalanceAfterDraft = Math.max(0, available - totalCreditRequested);

  const setQty = (productId: string, next: number) => {
    const value = Math.max(0, Math.floor(next) || 0);
    setAddonQty((m) => ({ ...m, [productId]: value }));
  };

  const buildAddonsPayload = (zeroAll: boolean) => {
    if (!data) return [];
    const out: {
      product_id: string;
      quantity: number;
      credit_used_cents: number;
    }[] = [];
    for (const line of selectedAddonLines) {
      const q = zeroAll ? 0 : line.quantity;
      if (q <= 0) continue;
      out.push({
        product_id: line.product.id,
        quantity: q,
        credit_used_cents: line.credit,
      });
    }
    return out;
  };

  const postConfirm = async () => {
    if (!data || !cycle || !canEdit) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const addons = buildAddonsPayload(false);
      if (totalCreditRequested > available) {
        setError("購物金折抵總額超過可用餘額");
        setBusy(false);
        return;
      }
      const subName =
        subscriberName.trim() || data.user_display_name?.trim() || "";
      const subPhone = subscriberPhone.trim() || data.user_phone?.trim() || "";
      const res = await fetch("/api/subscription/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription_id: data.subscription.id,
          cycle_id: cycle.id,
          addons,
          subscriber_name: subName || undefined,
          subscriber_phone: subPhone || undefined,
          recipient_name:
            (recipientSameAsSubscriber ? subName : recipientName.trim()) ||
            undefined,
          recipient_phone:
            (recipientSameAsSubscriber ? subPhone : recipientPhone.trim()) ||
            undefined,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const result = (await res.json()) as {
        order_id?: string;
        payment_required?: boolean;
      };
      const newOrderId = result.order_id;
      if (newOrderId) {
        const isCvs = subscriptionIsCvsPickup(data);
        openEcpayInPopup(
          buildEcpaySelectionRedirectPath(
            newOrderId,
            isCvs ? "CVS" : "HOME",
            isCvs
              ? ecpayCvsMethodFromSubscription(data)
              : ecpayHomeMethodFromSubscription(data),
            orderTotal,
          ),
        );
        return;
      }
      setMessage("已送出本期訂單確認");
    } catch (e) {
      setError(e instanceof Error ? e.message : "確認失敗");
    } finally {
      setBusy(false);
    }
  };

  if (orderLandingPhase === "complete" && orderId) {
    return (
      <div className="relative mx-auto flex max-w-[560px] flex-col items-center gap-6 text-center">
        <header className="space-y-3">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
            訂購完成
          </p>
          <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
            感謝你的訂閱
          </h1>
          <p className="text-base leading-8 text-zinc-500">
            付款已完成，我們已收到你的訂單。確認信將寄至你的電子信箱；後續每期訂購成立前也會再寄出通知。
          </p>
        </header>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/subscribe"
            className="inline-flex h-13 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-8 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50">
            回首頁
          </Link>
          <Link
            href="/subscribe"
            className="inline-flex h-13 items-center justify-center rounded-full bg-[#6351dc] px-8 text-sm font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
            瀏覽方案
          </Link>
        </div>
      </div>
    );
  }

  if (orderLandingPhase === "review_pay") {
    if (summaryLoading || (!confirmedSummary && !error)) {
      return (
        <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-white/70 bg-white/80 p-8 text-zinc-600 shadow-[0_18px_50px_rgba(36,26,77,0.08)] backdrop-blur">
          載入訂單資料中…
        </div>
      );
    }
    if (!confirmedSummary && error) {
      return (
        <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-red-200 bg-red-50 p-8 text-red-800 shadow-[0_18px_50px_rgba(36,26,77,0.08)]">
          {error}
        </div>
      );
    }
    if (confirmedSummary) {
      return (
        <SubscriptionStep3ReviewView
          summary={confirmedSummary}
          openEcpayInPopup={openEcpayInPopup}
          ecpayWaiting={ecpayWaiting}
          dismissEcpayOverlay={dismissEcpayWaiting}
        />
      );
    }
  }

  if (confirmedSummary && !orderLandingPhase) {
    const needsPayment =
      confirmedSummary.paymentRequired && confirmedSummary.orderId;
    const logisticsSelected =
      subscriptionFlowLogisticsComplete(confirmedSummary);
    const readyToPay = needsPayment && logisticsSelected;
    return (
      <>
        <div className="relative mx-auto flex max-w-[840px] flex-col gap-6">
          <header className="space-y-2">
            <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
              {needsPayment ? "訂單確認完成" : "訂購完成"}
            </p>
            <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
              {readyToPay
                ? "下一步：前往付款"
                : needsPayment
                  ? "下一步：收件方式"
                  : "已收到你的訂購"}
            </h1>
            <p className="text-base leading-8 text-zinc-500">
              {needsPayment
                ? "訂單已建立，請依序完成收件資訊與付款；付款完成後我們會寄送確認信到你的信箱。"
                : "以下是本次訂購明細。我們已寄送確認信到你的信箱；每月訂購成立前也會再次寄出通知，隨時可停止，不綁約。"}
            </p>
          </header>

          <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
            <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
              訂購明細
            </h2>
            <div className="mt-5 space-y-3">
              <div className="flex items-start justify-between gap-4 rounded-[20px] bg-[#faf7f2] px-5 py-4">
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    {confirmedSummary.planName}
                  </p>
                  <p className="mt-1 text-sm text-zinc-500">方案</p>
                </div>
                <p className="text-sm font-bold text-zinc-900">
                  {formatMoney(
                    confirmedSummary.planPriceCents,
                    confirmedSummary.currency,
                  )}
                </p>
              </div>

              {confirmedSummary.addons.map((addon, index) => (
                <div
                  key={`${addon.name}-${index}`}
                  className="flex items-start justify-between gap-4 rounded-[20px] border border-[#eee5da] px-5 py-4">
                  <div>
                    <p className="text-sm font-bold text-zinc-900">
                      {addon.name}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500">
                      數量 {addon.quantity}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-zinc-900">
                    {formatMoney(addon.subtotal, confirmedSummary.currency)}
                  </p>
                </div>
              ))}

              {confirmedSummary.creditAppliedCents > 0 ? (
                <div className="flex items-center justify-between rounded-[20px] border border-emerald-100 bg-emerald-50 px-5 py-4">
                  <span className="text-sm font-semibold text-emerald-800">
                    購物金折抵
                  </span>
                  <span className="text-sm font-bold text-emerald-800">
                    -{" "}
                    {formatMoney(
                      confirmedSummary.creditAppliedCents,
                      confirmedSummary.currency,
                    )}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between rounded-[22px] bg-[#f6f1ff] px-5 py-5">
                <span className="text-base font-semibold text-zinc-700">
                  總金額
                </span>
                <span className="text-[1.45rem] font-black tracking-[-0.03em] text-[#6351dc]">
                  {formatMoney(
                    confirmedSummary.totalCents,
                    confirmedSummary.currency,
                  )}
                </span>
              </div>
            </div>
          </section>

          {(confirmedSummary.subscriberName ||
            confirmedSummary.subscriberPhone ||
            confirmedSummary.subscriberEmail) && (
            <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
              <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
                訂閱人資訊
              </h2>
              <div className="mt-4 rounded-[20px] bg-[#faf7f2] px-5 py-4 space-y-1 text-sm text-zinc-600">
                {confirmedSummary.subscriberName && (
                  <p>
                    <span className="font-semibold text-zinc-900">姓名：</span>
                    {confirmedSummary.subscriberName}
                  </p>
                )}
                {confirmedSummary.subscriberPhone && (
                  <p>
                    <span className="font-semibold text-zinc-900">電話：</span>
                    {confirmedSummary.subscriberPhone}
                  </p>
                )}
                {confirmedSummary.subscriberEmail && (
                  <p>
                    <span className="font-semibold text-zinc-900">
                      電子郵件：
                    </span>
                    {confirmedSummary.subscriberEmail}
                  </p>
                )}
              </div>
            </section>
          )}

          <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
            <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
              配送與收件
            </h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-[20px] bg-[#faf7f2] px-5 py-4 text-zinc-600">
                <div className="space-y-1 border-b border-dashed border-[#e8e0d5] pb-3">
                  <p>
                    <span className="font-semibold text-zinc-900">
                      物流類型：
                    </span>
                    {logisticsTypeCustomerLabel(confirmedSummary)}
                  </p>
                  <p>
                    <span className="font-semibold text-zinc-900">
                      物流子類型：
                    </span>
                    {logisticsSubtypeCustomerLabel(
                      confirmedSummary,
                      logisticsSelected,
                    )}
                  </p>
                </div>
                <div className="space-y-1 pt-3">
                  <p>
                    <span className="font-semibold text-zinc-900">
                      收件人：
                    </span>
                    {confirmedSummary.recipientName ?? "—"}
                  </p>
                  <p>
                    <span className="font-semibold text-zinc-900">電話：</span>
                    {confirmedSummary.recipientPhone ?? "—"}
                  </p>
                  {!logisticsSelected ? (
                    <p className="pt-1 font-bold text-amber-900">
                      尚未完成收件方式設定（請於綠界選擇超商或填寫宅配）。
                    </p>
                  ) : confirmedSummary.cvsStoreId?.trim() ? (
                    <div className="space-y-1 pt-1">
                      <p>
                        <span className="font-semibold text-zinc-900">
                          門市：
                        </span>
                        {confirmedSummary.cvsStoreName ?? "—"}（
                        {confirmedSummary.cvsStoreId}）
                      </p>
                    </div>
                  ) : confirmedSummary.shippingAddress?.trim() ? (
                    <p className="pt-1">
                      <span className="font-semibold text-zinc-900">
                        地址：
                      </span>
                      {confirmedSummary.shippingAddress}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          {needsPayment && !logisticsSelected ? (
            <div className="rounded-[24px] border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
              <p className="font-semibold">請先完成收件方式（超商或宅配）。</p>
              <button
                type="button"
                disabled={!confirmedSummary.orderId}
                onClick={() => {
                  if (!confirmedSummary.orderId) return;
                  const p = ecpayRetrySelectionParams(confirmedSummary);
                  openEcpayInPopup(
                    buildEcpaySelectionRedirectPath(
                      confirmedSummary.orderId,
                      p.logisticsType,
                      p.method,
                      confirmedSummary.totalCents,
                    ),
                  );
                }}
                className="mt-3 inline-flex items-center rounded-full bg-[#6351dc] px-4 py-2 font-semibold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] disabled:cursor-not-allowed disabled:opacity-50">
                前往綠界設定收件方式
              </button>
            </div>
          ) : null}

          {needsPayment && logisticsSelected && (
            <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
              <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
                付款
              </h2>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() =>
                    openEcpayInPopup(
                      `/api/payments/ecpay/checkout?orderId=${encodeURIComponent(confirmedSummary.orderId!)}`,
                    )
                  }
                  className="inline-flex items-center rounded-full bg-[#6351dc] px-4 py-2 font-semibold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
                  下一步：前往付款
                </button>
              </div>
            </section>
          )}

          <div className="flex">
            <Link
              href="/subscribe"
              className="inline-flex h-13 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50">
              回首頁
            </Link>
          </div>
        </div>
        <EcpayWaitingOverlay
          open={ecpayWaiting}
          onDismiss={dismissEcpayWaiting}
        />
      </>
    );
  }

  if (loading || (effectiveOrderId && summaryLoading)) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-white/70 bg-white/80 p-8 text-zinc-600 shadow-[0_18px_50px_rgba(36,26,77,0.08)] backdrop-blur">
        載入中…
      </div>
    );
  }

  if (effectiveOrderId && !confirmedSummary) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-red-200 bg-red-50 p-8 text-red-800 shadow-[0_18px_50px_rgba(36,26,77,0.08)]">
        {error ?? "訂單摘要載入失敗，請重新整理後再試。"}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-red-200 bg-red-50 p-8 text-red-800 shadow-[0_18px_50px_rgba(36,26,77,0.08)]">
        {subscriptionId
          ? (error ?? "找不到訂閱")
          : "缺少 subscriptionId，請從訂購流程進入此頁。"}
      </div>
    );
  }

  return (
    <>
      <div className="relative mx-auto flex max-w-[1040px] flex-col gap-8">
        <header className="space-y-2">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
            步驟 2／加購與收件
          </p>
          <h1 className="text-[2.1rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.4rem]">
            加購確認
          </h1>
          <p className="max-w-3xl text-base font-medium leading-8 text-zinc-500">
            選擇本期加購與購物金折抵，並填寫收件人。接下來點「下一步：收件方式」時，會
            <strong className="font-semibold text-zinc-700">
              另開綠界視窗
            </strong>
            完成超商取貨或宅配設定；請在該視窗內操作，主畫面會保留在此流程。綠界會帶入此處填寫的「收件人」姓名與手機（與訂閱人分開；若勾選同訂閱人則兩者相同）。
          </p>
          <Link
            href="/"
            className="inline-flex text-sm font-semibold text-[#6351dc] underline-offset-4 hover:underline">
            回到首頁
          </Link>
        </header>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">
            訂閱方案
          </h2>
          <div className="mt-4 space-y-2">
            <p className="text-[1.45rem] font-black tracking-[-0.035em] text-zinc-900">
              {data.plan.name}
            </p>
            <p className="text-sm leading-7 text-zinc-500">
              {data.plan.description}
            </p>
            <p className="pt-1 text-[1.75rem] font-black tracking-[-0.035em] text-zinc-900">
              {formatMoney(data.plan.price_cents, planCurrency)}
              <span className="ml-2 text-base font-medium text-zinc-500">
                ／{billingIntervalLabel(data.plan.billing_interval)}
              </span>
            </p>
          </div>
        </section>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">
            購物金
          </h2>
          <p className="mt-1 text-sm leading-7 text-zinc-500">
            本期可用（結帳幣值以方案為準顯示）
          </p>
          <p className="mt-3 text-[1.45rem] font-black tracking-[-0.03em] text-emerald-700">
            你有 {formatMoney(available, planCurrency)} 可用
          </p>
          {totalCreditRequested > 0 && (
            <p className="mt-2 text-sm text-zinc-600">
              本次加購折抵合計：
              {formatMoney(totalCreditRequested, planCurrency)}
            </p>
          )}
        </section>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">
              可加購商品
            </h2>
            <span className="text-sm font-medium text-zinc-500">
              加購小計 {formatMoney(addonPreviewTotal, addonCurrency)}
            </span>
          </div>
          <p className="mt-2 text-sm leading-7 text-zinc-500">
            預設不加購（數量為 0）。有加購時可為每一項分配折抵金額。
          </p>
          <div className="mt-4 space-y-8">
            {addonGroups.map((group) => (
              <section key={group.key}>
                <h3 className="border-b border-[#eee5da] pb-3 text-base font-bold text-zinc-800">
                  {group.title}
                </h3>
                <ul className="divide-y divide-[#f1ebe3]">
                  {group.items.map((p) => {
                    const q = addonQty[p.id] ?? 0;
                    const unit = addonUnitPriceCents(p);
                    const list = listPriceCents(p);
                    const savePerUnit =
                      list != null && list > unit ? list - unit : 0;
                    return (
                      <li
                        key={p.id}
                        className="flex flex-col gap-5 py-6 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-[1.22rem] font-black tracking-[-0.025em] text-zinc-900">
                            {p.name}
                          </p>
                          <p className="mt-1 text-sm leading-7 text-zinc-500">
                            {p.description}
                          </p>
                          <div className="mt-2 flex flex-wrap items-baseline gap-2 text-base">
                            <span className="font-bold text-zinc-800">
                              加購價 {formatMoney(unit, p.currency)}
                            </span>
                            {list != null && list > unit && (
                              <>
                                <span className="text-zinc-400 line-through">
                                  {formatMoney(list, p.currency)}
                                </span>
                                <span className="text-emerald-700">
                                  每單位省{" "}
                                  {formatMoney(savePerUnit, p.currency)}
                                  {q > 0
                                    ? ` · 本期共省 ${formatMoney(savePerUnit * q, p.currency)}`
                                    : ""}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col gap-4 sm:w-[250px]">
                          <label className="text-sm font-semibold text-zinc-500">
                            數量
                            <div className="mt-2">
                              <QuantityStepper
                                value={q}
                                disabled={!canEdit || busy}
                                onDecrease={() => setQty(p.id, q - 1)}
                                onIncrease={() => setQty(p.id, q + 1)}
                              />
                            </div>
                          </label>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </section>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">
            總金額確認
          </h2>
          <div className="mt-5 space-y-4">
            <div className="rounded-[22px] bg-[#faf7f2] px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    {data.plan.name}
                  </p>
                  <p className="mt-1 text-sm text-zinc-500">方案金額</p>
                </div>
                <p className="text-sm font-bold text-zinc-900">
                  {formatMoney(planSubtotal, planCurrency)}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold text-zinc-500">
                <span>方案 + 加購商品</span>
                <span>
                  {selectedAddonLines.length === 0
                    ? "無加購"
                    : `${selectedAddonLines.length} 項加購`}
                </span>
              </div>
              {selectedAddonLines.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-[#e5ddd2] px-5 py-4 text-sm text-zinc-400">
                  目前沒有加購商品
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedAddonLines.map(
                    ({ product, quantity, subtotal, credit }) => (
                      <div
                        key={product.id}
                        className="rounded-[22px] border border-[#eee5da] bg-white px-5 py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="text-sm font-bold text-zinc-900">
                              {product.name}
                            </p>
                            <p className="mt-1 text-sm text-zinc-500">
                              數量 {quantity}
                            </p>
                            {credit > 0 ? (
                              <p className="mt-1 text-sm font-semibold text-emerald-700">
                                扣抵購物金{" "}
                                {formatMoney(credit, product.currency)}
                              </p>
                            ) : null}
                          </div>
                          <p className="text-sm font-bold text-zinc-900">
                            {formatMoney(subtotal, product.currency)}
                          </p>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            <div className="rounded-[24px] bg-[#f6f1ff] px-5 py-5">
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500">方案金額</span>
                  <span className="font-bold text-zinc-900">
                    {formatMoney(planSubtotal, planCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#6351dc]">
                    加購商品小計（可以購物金扣抵）
                  </span>
                  <span className="font-bold text-[#6351dc]">
                    {formatMoney(addonPreviewTotal, addonCurrency)}
                  </span>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-zinc-800">
                    扣抵購物金
                    <span className="font-normal text-zinc-500">
                      （餘額：
                      {formatMoney(creditBalanceAfterDraft, addonCurrency)}）
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={
                      !canEdit ||
                      busy ||
                      addonPreviewTotal <= 0 ||
                      maxAddonCreditAllowed <= 0
                    }
                    onClick={() =>
                      setRequestedAddonCreditCents(maxAddonCreditAllowed)
                    }
                    className="inline-flex shrink-0 items-center rounded-full border border-[#6351dc] bg-white px-3 py-1 text-xs font-bold text-[#6351dc] shadow-sm transition hover:bg-[#f6f1ff] disabled:cursor-not-allowed disabled:border-zinc-200 disabled:text-zinc-400 disabled:shadow-none">
                    全部扣抵
                  </button>
                </div>
                <div className="w-full shrink-0 sm:w-[160px]">
                  <CreditInput
                    disabled={!canEdit || busy}
                    wrapperClassName="bg-white"
                    committedCents={requestedAddonCreditCents}
                    maxCents={maxAddonCreditAllowed}
                    onCommit={(cents) => setRequestedAddonCreditCents(cents)}
                  />
                </div>
              </div>
              {addonPreviewTotal <= 0 && canEdit && !busy ? (
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                  請先在上方「可加購商品」設定數量，即可使用「全部扣抵」或輸入購物金（扣抵上限為加購小計）。
                </p>
              ) : null}
              <div className="mt-4 flex items-center justify-between border-t border-[#ddd3fb] pt-4">
                <span className="text-base font-semibold text-zinc-700">
                  總金額確認
                </span>
                <span className="text-[1.6rem] font-black tracking-[-0.03em] text-[#6351dc]">
                  {formatMoney(orderTotal, planCurrency)}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">
            訂閱人資訊
          </h2>
          <p className="mt-1 text-sm leading-7 text-zinc-500">
            以下為你在首頁填寫的訂閱人資料；若要修改請回首頁重新建立訂閱流程。
          </p>
          <div className="mt-4 space-y-1 rounded-[20px] bg-[#faf7f2] px-5 py-4 text-sm text-zinc-600">
            <p>
              <span className="font-semibold text-zinc-900">姓名：</span>
              {subscriberName || data.user_display_name || "—"}
            </p>
            <p>
              <span className="font-semibold text-zinc-900">手機：</span>
              {subscriberPhone || data.user_phone || "—"}
            </p>
            <p>
              <span className="font-semibold text-zinc-900">電子郵件：</span>
              {data.user_email ?? "—"}
            </p>
          </div>
        </section>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">
            收件人
          </h2>
          <label className="mt-4 flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={recipientSameAsSubscriber}
              onChange={(e) => setRecipientSameAsSubscriber(e.target.checked)}
              disabled={!canEdit || busy}
              className="h-4 w-4 rounded border-[#e5ddd2] accent-[#6351dc]"
            />
            <span className="text-sm font-semibold text-zinc-700">
              同訂閱人
            </span>
          </label>
          {!recipientSameAsSubscriber && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-zinc-600">
                  收件人姓名
                </span>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="請輸入收件人姓名"
                  disabled={!canEdit || busy}
                  className="rounded-xl border border-[#e5ddd2] bg-[#faf7f2] px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#6351dc]/30 disabled:opacity-50"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-zinc-600">
                  收件人電話
                </span>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="請輸入收件人手機號碼"
                  disabled={!canEdit || busy}
                  className="rounded-xl border border-[#e5ddd2] bg-[#faf7f2] px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#6351dc]/30 disabled:opacity-50"
                />
              </label>
            </div>
          )}
        </section>

        {message && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {message}
          </p>
        )}
        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}
        {!canEdit && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            此週期已確認或已出帳，無法再次編輯加購與折抵。
          </p>
        )}

        {canEdit && (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href={`/subscribe?plan=${encodeURIComponent(data.plan.slug)}`}
              className="inline-flex h-13 flex-1 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50">
              回首頁
            </Link>
            <button
              type="button"
              onClick={() => void postConfirm()}
              disabled={busy}
              className="inline-flex h-13 flex-2 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? "處理中…" : "下一步：收件方式"}
            </button>
          </div>
        )}
      </div>
      <EcpayWaitingOverlay
        open={ecpayWaiting}
        onDismiss={dismissEcpayWaiting}
      />
    </>
  );
}

function QuantityStepper({
  value,
  disabled,
  onDecrease,
  onIncrease,
}: {
  value: number;
  disabled: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <div className="flex items-center rounded-[18px] border border-[#e5ddd2] bg-[#fbf8f4] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
      <button
        type="button"
        disabled={disabled || value <= 0}
        onClick={onDecrease}
        className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white text-xl font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40">
        −
      </button>
      <div className="flex-1 text-center text-[1.1rem] font-black tracking-[-0.02em] text-zinc-900">
        {value}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onIncrease}
        className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#6351dc] text-xl font-semibold text-white transition hover:bg-[#5543d4] disabled:opacity-40">
        +
      </button>
    </div>
  );
}

function CreditInput({
  committedCents,
  maxCents,
  disabled,
  onCommit,
  wrapperClassName = "bg-[#fbf8f4]",
}: {
  committedCents: number;
  maxCents: number;
  disabled: boolean;
  onCommit: (cents: number) => void;
  wrapperClassName?: string;
}) {
  const formatted = centsToYuanInputValue(committedCents);
  const [draft, setDraft] = useState(formatted);
  useEffect(() => {
    setDraft(formatted);
  }, [formatted]);

  return (
    <div
      className={`flex items-center rounded-[18px] border border-[#e5ddd2] px-4 py-3 ${wrapperClassName}`}>
      <span className="text-base font-bold text-zinc-400">$</span>
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={draft}
        onChange={(e) => {
          if (disabled) return;
          const raw = e.target.value;
          setDraft(raw);
          const trimmed = raw.trim().replace(/,/g, "");
          if (trimmed === "" || trimmed === ".") return;
          const yuan = Number.parseFloat(trimmed);
          if (!Number.isFinite(yuan) || yuan < 0) return;
          onCommit(Math.min(yuanToCents(yuan), maxCents));
        }}
        onBlur={() => {
          if (disabled) return;
          const trimmed = draft.trim().replace(/,/g, "");
          if (trimmed === "" || trimmed === ".") {
            onCommit(0);
            setDraft("0");
            return;
          }
          const yuan = Number.parseFloat(trimmed);
          if (!Number.isFinite(yuan) || yuan < 0) {
            setDraft(centsToYuanInputValue(committedCents));
            return;
          }
          const cents = Math.min(yuanToCents(yuan), maxCents);
          onCommit(cents);
          setDraft(centsToYuanInputValue(cents));
        }}
        className="ml-2 w-full bg-transparent text-right text-base font-bold text-zinc-900 outline-none placeholder:text-zinc-300 disabled:opacity-50"
        placeholder="0"
      />
    </div>
  );
}
