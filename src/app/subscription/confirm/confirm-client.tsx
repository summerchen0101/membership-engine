"use client";

import { billingIntervalLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import { centsToYuanInputValue, yuanToCents } from "@/lib/twd-money";
import { addonUnitPriceCents } from "@/lib/product-pricing";
import type { GetSubscriptionConfirmResponse } from "@/types/api";
import type { Product } from "@/types/database";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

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
  cvsStoreId?: string | null;
  cvsStoreName?: string | null;
  cvsStoreAddress?: string | null;
  shippingAddress?: string | null;
  preferredCvsSubtype?: string | null;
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
  shipping_address: string | null;
  cvs_store_id: string | null;
  cvs_store_name: string | null;
  cvs_store_address: string | null;
  preferred_cvs_subtype: string | null;
};

const FRONT_CVS_OPTIONS = [
  { label: "7-ELEVEN", method: "UNIMARTC2C" },
  { label: "全家", method: "FAMIC2C" },
  { label: "OK", method: "OKMARTC2C" },
] as const;

export function SubscriptionConfirmClient() {
  const search = useSearchParams();
  const subscriptionId = search.get("subscription_id") ?? search.get("subscriptionId") ?? "";
  const orderId = search.get("orderId") ?? "";

  const [data, setData] = useState<GetSubscriptionConfirmResponse | null>(null);
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [requestedAddonCreditCents, setRequestedAddonCreditCents] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedSummary, setConfirmedSummary] = useState<ConfirmedSummary | null>(null);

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
      setRequestedAddonCreditCents(totalRequestedCredit);
    } catch (e) {
      setError(e instanceof Error ? e.message : "載入失敗");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!orderId || confirmedSummary) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/summary`);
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
          cvsStoreId: json.cvs_store_id,
          cvsStoreName: json.cvs_store_name,
          cvsStoreAddress: json.cvs_store_address,
          shippingAddress: json.shipping_address,
          preferredCvsSubtype: json.preferred_cvs_subtype,
        });
      } catch {
        // Keep original flow if summary hydration fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, confirmedSummary]);

  const planCurrency = data?.plan.currency ?? "TWD";
  const available = data?.available_credit_cents ?? 0;
  const cycle = data?.cycle;
  const canEdit = cycle?.status === "pending";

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
    return [...m.values()].sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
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
  const orderTotal = Math.max(0, planSubtotal + addonPreviewTotal - totalCreditRequested);
  const maxAddonCreditAllowed = Math.min(available, addonPreviewTotal);

  const setQty = (productId: string, next: number) => {
    const value = Math.max(0, Math.floor(next) || 0);
    setAddonQty((m) => ({ ...m, [productId]: value }));
  };

  const buildAddonsPayload = (zeroAll: boolean) => {
    if (!data) return [];
    const out: { product_id: string; quantity: number; credit_used_cents: number }[] = [];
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
      const res = await fetch("/api/subscription/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription_id: data.subscription.id,
          cycle_id: cycle.id,
          addons,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const result = (await res.json()) as { order_id?: string; payment_required?: boolean };
      setConfirmedSummary({
        planName: data.plan.name,
        planPriceCents: planSubtotal,
        currency: planCurrency,
        addons: selectedAddonLines.map((line) => ({
          name: line.product.name,
          quantity: line.quantity,
          subtotal: line.subtotal,
        })),
        creditAppliedCents: totalCreditRequested,
        totalCents: orderTotal,
        orderId: result.order_id,
        paymentRequired: result.payment_required,
        shippingMethod:
          typeof data.subscription.metadata?.delivery === "object" &&
          data.subscription.metadata?.delivery &&
          typeof (data.subscription.metadata.delivery as Record<string, unknown>).cvs_subtype === "string"
            ? ((data.subscription.metadata.delivery as Record<string, unknown>).cvs_subtype as string)
            : typeof data.subscription.metadata?.delivery === "object" &&
                (data.subscription.metadata.delivery as Record<string, unknown>).type === "home_delivery"
              ? "home_delivery"
              : "cvs_pickup",
        shippingCarrier:
          typeof data.subscription.metadata?.delivery === "object" &&
          (data.subscription.metadata.delivery as Record<string, unknown>).type === "cvs_pickup"
            ? "ecpay_cvs"
            : null,
        shippingAddress:
          typeof data.subscription.metadata?.delivery === "object" &&
          typeof (data.subscription.metadata.delivery as Record<string, unknown>).address === "string"
            ? ((data.subscription.metadata.delivery as Record<string, unknown>).address as string)
            : null,
        preferredCvsSubtype:
          typeof data.subscription.metadata?.delivery === "object" &&
          typeof (data.subscription.metadata.delivery as Record<string, unknown>).cvs_subtype === "string"
            ? ((data.subscription.metadata.delivery as Record<string, unknown>).cvs_subtype as string)
            : null,
      });
      setMessage("已送出本期訂單確認");
    } catch (e) {
      setError(e instanceof Error ? e.message : "確認失敗");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-white/70 bg-white/80 p-8 text-zinc-600 shadow-[0_18px_50px_rgba(36,26,77,0.08)] backdrop-blur">
        載入中…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-red-200 bg-red-50 p-8 text-red-800 shadow-[0_18px_50px_rgba(36,26,77,0.08)]">
        {subscriptionId ? error ?? "找不到訂閱" : "缺少 subscriptionId，請從訂購流程進入此頁。"}
      </div>
    );
  }

  if (confirmedSummary) {
    return (
      <div className="relative mx-auto flex max-w-[840px] flex-col gap-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">訂購完成</p>
          <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
            已收到你的訂購
          </h1>
          <p className="text-base leading-8 text-zinc-500">
            以下是本次訂購明細。我們已寄送確認信到你的信箱；每月訂購成立前也會再次寄出通知，
            隨時可停止，不綁約。
          </p>
        </header>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">訂購明細</h2>
          <div className="mt-5 space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-[20px] bg-[#faf7f2] px-5 py-4">
              <div>
                <p className="text-sm font-bold text-zinc-900">{confirmedSummary.planName}</p>
                <p className="mt-1 text-sm text-zinc-500">方案</p>
              </div>
              <p className="text-sm font-bold text-zinc-900">
                {formatMoney(confirmedSummary.planPriceCents, confirmedSummary.currency)}
              </p>
            </div>

            {confirmedSummary.addons.map((addon, index) => (
              <div
                key={`${addon.name}-${index}`}
                className="flex items-start justify-between gap-4 rounded-[20px] border border-[#eee5da] px-5 py-4"
              >
                <div>
                  <p className="text-sm font-bold text-zinc-900">{addon.name}</p>
                  <p className="mt-1 text-sm text-zinc-500">數量 {addon.quantity}</p>
                </div>
                <p className="text-sm font-bold text-zinc-900">
                  {formatMoney(addon.subtotal, confirmedSummary.currency)}
                </p>
              </div>
            ))}

            {confirmedSummary.creditAppliedCents > 0 ? (
              <div className="flex items-center justify-between rounded-[20px] border border-emerald-100 bg-emerald-50 px-5 py-4">
                <span className="text-sm font-semibold text-emerald-800">購物金折抵</span>
                <span className="text-sm font-bold text-emerald-800">
                  - {formatMoney(confirmedSummary.creditAppliedCents, confirmedSummary.currency)}
                </span>
              </div>
            ) : null}

            <div className="flex items-center justify-between rounded-[22px] bg-[#f6f1ff] px-5 py-5">
              <span className="text-base font-semibold text-zinc-700">總金額</span>
              <span className="text-[1.45rem] font-black tracking-[-0.03em] text-[#6351dc]">
                {formatMoney(confirmedSummary.totalCents, confirmedSummary.currency)}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">配送資訊</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-[20px] bg-[#faf7f2] px-5 py-4">
              <p className="font-bold text-zinc-900">
                {confirmedSummary.shippingCarrier === "ecpay_cvs" ||
                confirmedSummary.shippingMethod?.includes("c2c") ||
                confirmedSummary.shippingMethod === "cvs_pickup"
                  ? "超商取貨"
                  : "宅配到府"}
              </p>
              {confirmedSummary.shippingCarrier === "ecpay_cvs" ||
              confirmedSummary.shippingMethod?.includes("c2c") ||
              confirmedSummary.shippingMethod === "cvs_pickup" ? (
                confirmedSummary.cvsStoreId ? (
                  <div className="mt-2 space-y-1 text-zinc-600">
                    <p>門市：{confirmedSummary.cvsStoreName ?? "—"}（{confirmedSummary.cvsStoreId}）</p>
                    <p>{confirmedSummary.cvsStoreAddress ?? "—"}</p>
                  </div>
                ) : (
                  <div className="mt-2 space-y-3 text-zinc-600">
                    <p>尚未選擇取貨門市，可直接完成綠界超商選店。</p>
                    <div className="flex flex-wrap gap-2">
                      {FRONT_CVS_OPTIONS.map((option) => {
                        const returnTo = subscriptionId
                          ? `/subscription/confirm?subscriptionId=${encodeURIComponent(subscriptionId)}&orderId=${encodeURIComponent(
                              confirmedSummary.orderId ?? "",
                            )}`
                          : `/subscription/confirm?orderId=${encodeURIComponent(confirmedSummary.orderId ?? "")}`;
                        const href = confirmedSummary.orderId
                          ? `/api/admin/logistics/ecpay/selection?orderId=${encodeURIComponent(
                              confirmedSummary.orderId,
                            )}&method=${encodeURIComponent(option.method)}&goodsAmount=${encodeURIComponent(
                              String(Math.max(1, Math.round(confirmedSummary.totalCents / 100))),
                            )}&returnTo=${encodeURIComponent(returnTo)}`
                          : "#";
                        return (
                          <a
                            key={option.method}
                            href={href}
                            className={`inline-flex items-center rounded-full px-4 py-2 font-semibold transition ${
                              confirmedSummary.preferredCvsSubtype === option.method
                                ? "bg-[#6351dc] text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)]"
                                : "border border-[#ddd3c7] bg-white text-zinc-700 hover:bg-zinc-50"
                            }`}
                          >
                            選擇{option.label}門市
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : (
                <p className="mt-2 text-zinc-600">{confirmedSummary.shippingAddress ?? "將配送到你填寫的地址"}</p>
              )}
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row">
          {confirmedSummary.paymentRequired && confirmedSummary.orderId ? (
            <a
              href={`/api/payments/ecpay/checkout?orderId=${encodeURIComponent(confirmedSummary.orderId)}`}
              className="inline-flex h-13 flex-1 items-center justify-center rounded-full bg-[#2f9e69] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(47,158,105,0.24)] transition hover:bg-[#27885a]"
            >
              前往綠界付款
            </a>
          ) : null}
          <Link
            href="/"
            className="inline-flex h-13 flex-1 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50"
          >
            回到首頁
          </Link>
          <Link
            href="/subscribe"
            className="inline-flex h-13 flex-1 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]"
          >
            查看其他方案
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto flex max-w-[1040px] flex-col gap-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">訂閱確認</p>
        <h1 className="text-[2.1rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.4rem]">訂單確認</h1>
        <p className="max-w-3xl text-base font-medium leading-8 text-zinc-500">
          確認本期訂閱、選擇加購並分配購物金折抵。送出後此週期僅能確認一次；重複送出會被拒絕。
        </p>
        <Link
          href="/"
          className="inline-flex text-sm font-semibold text-[#6351dc] underline-offset-4 hover:underline"
        >
          回到首頁
        </Link>
      </header>

      <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
        <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">訂閱方案</h2>
        <div className="mt-4 space-y-2">
          <p className="text-[1.45rem] font-black tracking-[-0.035em] text-zinc-900">{data.plan.name}</p>
          <p className="text-sm leading-7 text-zinc-500">{data.plan.description}</p>
          <p className="pt-1 text-[1.75rem] font-black tracking-[-0.035em] text-zinc-900">
            {formatMoney(data.plan.price_cents, planCurrency)}
            <span className="ml-2 text-base font-medium text-zinc-500">
              ／{billingIntervalLabel(data.plan.billing_interval)}
            </span>
          </p>
        </div>
      </section>

      <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
        <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">購物金</h2>
        <p className="mt-1 text-sm leading-7 text-zinc-500">本期可用（結帳幣值以方案為準顯示）</p>
        <p className="mt-3 text-[1.45rem] font-black tracking-[-0.03em] text-emerald-700">
          你有 {formatMoney(available, planCurrency)} 可用
        </p>
        {totalCreditRequested > 0 && (
          <p className="mt-2 text-sm text-zinc-600">
            本次加購折抵合計：{formatMoney(totalCreditRequested, planCurrency)}
          </p>
        )}
      </section>

      <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
        <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">配送方式</h2>
        {typeof data.subscription.metadata?.delivery === "object" &&
        data.subscription.metadata?.delivery &&
        (data.subscription.metadata.delivery as Record<string, unknown>).type === "cvs_pickup" ? (
          <div className="mt-3 rounded-[22px] bg-[#faf7f2] px-5 py-4">
            <p className="text-sm font-bold text-zinc-900">超商取貨</p>
            <p className="mt-1 text-sm leading-7 text-zinc-500">
              送出本次訂購後，可直接前往綠界選擇超商門市。
            </p>
          </div>
        ) : (
          <div className="mt-3 rounded-[22px] bg-[#faf7f2] px-5 py-4">
            <p className="text-sm font-bold text-zinc-900">宅配到府</p>
            <p className="mt-1 text-sm leading-7 text-zinc-500">
              {typeof data.subscription.metadata?.delivery === "object" &&
              typeof (data.subscription.metadata.delivery as Record<string, unknown>).address === "string"
                ? ((data.subscription.metadata.delivery as Record<string, unknown>).address as string)
                : "將配送到你填寫的地址"}
            </p>
          </div>
        )}
      </section>

      <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">可加購商品</h2>
          <span className="text-sm font-medium text-zinc-500">
            加購小計 {formatMoney(addonPreviewTotal, addonCurrency)}
          </span>
        </div>
        <p className="mt-2 text-sm leading-7 text-zinc-500">預設不加購（數量為 0）。有加購時可為每一項分配折抵金額。</p>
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
                  const savePerUnit = list != null && list > unit ? list - unit : 0;
                  return (
                    <li
                      key={p.id}
                      className="flex flex-col gap-5 py-6 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[1.22rem] font-black tracking-[-0.025em] text-zinc-900">{p.name}</p>
                        <p className="mt-1 text-sm leading-7 text-zinc-500">{p.description}</p>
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
                                每單位省 {formatMoney(savePerUnit, p.currency)}
                                {q > 0 ? ` · 本期共省 ${formatMoney(savePerUnit * q, p.currency)}` : ""}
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
        <h2 className="text-[1.45rem] font-black tracking-[-0.03em] text-zinc-900">總金額確認</h2>
        <div className="mt-5 space-y-4">
          <div className="rounded-[22px] bg-[#faf7f2] px-5 py-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-zinc-900">{data.plan.name}</p>
                <p className="mt-1 text-sm text-zinc-500">方案金額</p>
              </div>
              <p className="text-sm font-bold text-zinc-900">{formatMoney(planSubtotal, planCurrency)}</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm font-semibold text-zinc-500">
              <span>方案 + 加購商品</span>
              <span>{selectedAddonLines.length === 0 ? "無加購" : `${selectedAddonLines.length} 項加購`}</span>
            </div>
            {selectedAddonLines.length === 0 ? (
              <div className="rounded-[22px] border border-dashed border-[#e5ddd2] px-5 py-4 text-sm text-zinc-400">
                目前沒有加購商品
              </div>
            ) : (
              <div className="space-y-3">
                {selectedAddonLines.map(({ product, quantity, subtotal, credit }) => (
                  <div key={product.id} className="rounded-[22px] border border-[#eee5da] bg-white px-5 py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-zinc-900">{product.name}</p>
                        <p className="mt-1 text-sm text-zinc-500">數量 {quantity}</p>
                        {credit > 0 ? (
                          <p className="mt-1 text-sm font-semibold text-emerald-700">
                            扣抵購物金 {formatMoney(credit, product.currency)}
                          </p>
                        ) : null}
                      </div>
                      <p className="text-sm font-bold text-zinc-900">{formatMoney(subtotal, product.currency)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[24px] bg-[#f6f1ff] px-5 py-5">
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">方案金額</span>
                <span className="font-bold text-zinc-900">{formatMoney(planSubtotal, planCurrency)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">加購商品小計</span>
                <span className="font-bold text-zinc-900">{formatMoney(addonPreviewTotal, addonCurrency)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">扣抵的購物金（加購商品）</span>
                <span className="font-bold text-emerald-700">- {formatMoney(totalCreditRequested, addonCurrency)}</span>
              </div>
            </div>
            <div className="mt-4">
              <label className="text-sm font-semibold text-zinc-500">
                統一輸入本次要扣的購物金（最多 {formatMoney(maxAddonCreditAllowed, addonCurrency)}）
                <div className="mt-2">
                  <CreditInput
                    disabled={!canEdit || busy || addonPreviewTotal <= 0}
                    value={requestedAddonCreditCents === 0 ? "0" : centsToYuanInputValue(totalCreditRequested)}
                    onChange={(raw) => {
                      const trimmed = raw.trim();
                      if (trimmed === "") {
                        setRequestedAddonCreditCents(0);
                        return;
                      }
                      const yuan = Number.parseFloat(trimmed.replace(/,/g, ""));
                      if (!Number.isFinite(yuan) || yuan < 0) return;
                      setRequestedAddonCreditCents(Math.min(yuanToCents(yuan), maxAddonCreditAllowed));
                    }}
                  />
                </div>
              </label>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-[#ddd3fb] pt-4">
              <span className="text-base font-semibold text-zinc-700">總金額確認</span>
              <span className="text-[1.6rem] font-black tracking-[-0.03em] text-[#6351dc]">
                {formatMoney(orderTotal, planCurrency)}
              </span>
            </div>
          </div>
        </div>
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
            className="inline-flex h-13 flex-1 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50"
          >
            重選方案
          </Link>
          <button
            type="button"
            onClick={() => void postConfirm()}
            disabled={busy}
            className="inline-flex h-13 flex-1 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "處理中…" : "送出訂購"}
          </button>
        </div>
      )}
    </div>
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
        className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white text-xl font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40"
      >
        −
      </button>
      <div className="flex-1 text-center text-[1.1rem] font-black tracking-[-0.02em] text-zinc-900">{value}</div>
      <button
        type="button"
        disabled={disabled}
        onClick={onIncrease}
        className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#6351dc] text-xl font-semibold text-white transition hover:bg-[#5543d4] disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

function CreditInput({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center rounded-[18px] border border-[#e5ddd2] bg-[#fbf8f4] px-4 py-3">
      <span className="text-base font-bold text-zinc-400">$</span>
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="ml-2 w-full bg-transparent text-right text-base font-bold text-zinc-900 outline-none placeholder:text-zinc-300 disabled:opacity-50"
        placeholder="0"
      />
    </div>
  );
}
