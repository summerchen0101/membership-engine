"use client";

import { billingIntervalLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import { centsToYuanInputValue, yuanToCents } from "@/lib/twd-money";
import { addonUnitPriceCents } from "@/lib/product-pricing";
import { buildEcpaySelectionRedirectPath } from "@/lib/logistics-v2-shared";
import type { GetSubscriptionConfirmResponse } from "@/types/api";
import type { Product } from "@/types/database";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EcpayWaitingOverlay } from "../confirm/ecpay-waiting-overlay";
import { SubscriptionPostConfirmSummaryView } from "../confirm/subscription-post-confirm-summary";
import type { ConfirmedSummary, OrderSummaryResponse } from "../confirm/subscription-flow-shared";
import {
  ecpayCvsMethodFromSubscription,
  ecpayHomeMethodFromSubscription,
  mapOrderSummaryToConfirmed,
  subscriptionIsCvsPickup,
} from "../confirm/subscription-flow-shared";
import { useEcpayPopup } from "../confirm/use-ecpay-popup";

function listPriceCents(p: Product): number | null {
  const raw = p.metadata?.list_price_cents;
  return typeof raw === "number" && raw > 0 ? raw : null;
}

/** 步驟 2：加購、折抵與收件人；送出後開啟綠界物流。 */
export function SubscriptionReviewClient({
  subscriptionId,
  orderId = "",
  initialOrderSummary,
}: {
  subscriptionId: string;
  /** 僅相容舊網址；一般流程為空字串。 */
  orderId?: string;
  initialOrderSummary:
    | (OrderSummaryResponse & { error?: undefined })
    | { error: string }
    | null;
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
  const router = useRouter();
  const effectiveOrderId = orderId || data?.order_id || "";
  const { openEcpayInPopup, ecpayWaiting, ecpayMode, reopenEcpayPopup, confirmPaidManually } = useEcpayPopup({
    onPaymentConfirmed: () => window.location.reload(),
    onPaymentPendingNavigate: (pendingOrderId) => {
      const qs = new URLSearchParams({
        orderId: pendingOrderId,
        paymentPending: "1",
      });
      if (subscriptionId.trim()) qs.set("subscriptionId", subscriptionId.trim());
      window.location.assign(`/subscription/complete?${qs.toString()}`);
    },
  });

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
    if (orderId) {
      setLoading(false);
      return;
    }
    void load();
  }, [load, orderId]);

  /** 訂單已開立且週期已非 pending 時，網址若僅有 subscription，會卡在唯讀步驟 2；導向含 orderId 以進入付款／收件流程。 */
  useEffect(() => {
    if (orderId?.trim()) return;
    const oid = data?.order_id?.trim();
    if (!oid || !data) return;
    const st = (data.cycle?.status ?? "").toString().trim().toLowerCase();
    if (st === "pending") return;
    const sid = subscriptionId.trim() || data.subscription.id;
    router.replace(
      `/subscription/shipping?subscription_id=${encodeURIComponent(sid)}&orderId=${encodeURIComponent(oid)}`,
    );
  }, [data, orderId, router, subscriptionId]);

  useEffect(() => {
    if (initialOrderSummary && "error" in initialOrderSummary) {
      setError(initialOrderSummary.error ?? "發生錯誤");
      setLoading(false);
    }
  }, [initialOrderSummary]);

  useEffect(() => {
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
        setConfirmedSummary(mapOrderSummaryToConfirmed(json));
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
  }, [effectiveOrderId, confirmedSummary, initialOrderSummary, orderId]);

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

  if (confirmedSummary) {
    return (
      <SubscriptionPostConfirmSummaryView
        summary={confirmedSummary}
        openEcpayInPopup={openEcpayInPopup}
        ecpayWaiting={ecpayWaiting}
        ecpayMode={ecpayMode}
        reopenEcpayPopup={reopenEcpayPopup}
        confirmPaidManually={confirmPaidManually}
      />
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
        mode={ecpayMode}
        onReopen={reopenEcpayPopup}
        onConfirmPaid={confirmPaidManually}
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
