"use client";

import { billingIntervalLabel, cycleStatusLabel } from "@/lib/admin-ui-labels";
import { DEMO_SUBSCRIPTION_ID } from "@/lib/demo";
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

export function SubscriptionConfirmClient() {
  const search = useSearchParams();
  const subscriptionId =
    search.get("subscription_id") ?? search.get("subscriptionId") ?? DEMO_SUBSCRIPTION_ID;

  const [data, setData] = useState<GetSubscriptionConfirmResponse | null>(null);
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  /** Per product, shopping credit applied to that line (cents). */
  const [creditByProduct, setCreditByProduct] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      const credit: Record<string, number> = {};
      for (const p of json.addon_products) {
        qty[p.id] = 0;
        credit[p.id] = 0;
      }
      for (const row of json.existing_addons) {
        qty[row.product_id] = row.quantity;
        credit[row.product_id] = row.credit_used_cents;
      }
      setAddonQty(qty);
      setCreditByProduct(credit);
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

  const totalCreditRequested = useMemo(() => {
    if (!data) return 0;
    let sum = 0;
    for (const p of data.addon_products) {
      const q = addonQty[p.id] ?? 0;
      if (q <= 0) continue;
      sum += Math.max(0, creditByProduct[p.id] ?? 0);
    }
    return sum;
  }, [data, addonQty, creditByProduct]);

  const addonCurrency = data?.addon_products[0]?.currency ?? "TWD";

  const buildAddonsPayload = (zeroAll: boolean) => {
    if (!data) return [];
    const out: { product_id: string; quantity: number; credit_used_cents: number }[] = [];
    for (const p of data.addon_products) {
      const q = zeroAll ? 0 : addonQty[p.id] ?? 0;
      if (q <= 0) continue;
      const lineMax = addonUnitPriceCents(p) * q;
      const c = Math.min(Math.max(0, creditByProduct[p.id] ?? 0), lineMax);
      out.push({ product_id: p.id, quantity: q, credit_used_cents: c });
    }
    return out;
  };

  const postConfirm = async (zeroAll: boolean) => {
    if (!data || !cycle || !canEdit) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const addons = buildAddonsPayload(zeroAll);
      if (!zeroAll && totalCreditRequested > available) {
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
      setMessage(zeroAll ? "已確認本週期（不加購）" : "已確認本週期與加購內容");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "確認失敗");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-zinc-600 shadow-sm">
        載入中…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-red-800 shadow-sm">
        {error ?? "找不到訂閱"}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-violet-600">訂閱確認</p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">訂單確認</h1>
        <p className="text-sm text-zinc-600">
          確認本期訂閱、選擇加購並分配購物金折抵。送出後此週期僅能確認一次；重複送出會被拒絕。
        </p>
        <Link
          href="/"
          className="inline-flex text-sm font-medium text-violet-600 underline-offset-4 hover:underline"
        >
          回到首頁
        </Link>
      </header>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-medium text-zinc-900">訂閱方案</h2>
        <div className="mt-4 space-y-1">
          <p className="text-base font-medium">{data.plan.name}</p>
          <p className="text-sm text-zinc-600">{data.plan.description}</p>
          <p className="pt-2 text-2xl font-semibold text-zinc-900">
            {formatMoney(data.plan.price_cents, planCurrency)}
            <span className="ml-2 text-sm font-normal text-zinc-500">
              ／{billingIntervalLabel(data.plan.billing_interval)}
            </span>
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-medium text-zinc-900">購物金</h2>
        <p className="mt-1 text-sm text-zinc-600">本期可用（結帳幣值以方案為準顯示）</p>
        <p className="mt-3 text-3xl font-semibold text-emerald-700">
          你有 {formatMoney(available, planCurrency)} 可用
        </p>
        {totalCreditRequested > 0 && (
          <p className="mt-2 text-sm text-zinc-600">
            本次加購折抵合計：{formatMoney(totalCreditRequested, planCurrency)}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-medium text-zinc-900">可加購商品</h2>
          <span className="text-sm text-zinc-500">
            加購小計 {formatMoney(addonPreviewTotal, addonCurrency)}
          </span>
        </div>
        <p className="mt-2 text-xs text-zinc-500">預設不加購（數量為 0）。有加購時可為每一項分配折抵金額。</p>
        <div className="mt-4 space-y-8">
          {addonGroups.map((group) => (
            <section key={group.key}>
              <h3 className="border-b border-zinc-200 pb-2 text-sm font-semibold text-zinc-800">
                {group.title}
              </h3>
              <ul className="divide-y divide-zinc-100">
                {group.items.map((p) => {
                  const q = addonQty[p.id] ?? 0;
                  const unit = addonUnitPriceCents(p);
                  const list = listPriceCents(p);
                  const savePerUnit = list != null && list > unit ? list - unit : 0;
                  const lineMaxCents = q * unit;
                  const creditCents = Math.min(Math.max(0, creditByProduct[p.id] ?? 0), lineMaxCents || 0);
                  return (
                    <li
                      key={p.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-zinc-900">{p.name}</p>
                        <p className="text-sm text-zinc-600">{p.description}</p>
                        <div className="mt-1 flex flex-wrap items-baseline gap-2 text-sm">
                          <span className="font-medium text-zinc-800">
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
                      <div className="flex shrink-0 flex-col gap-3 sm:w-56">
                        <label className="text-sm text-zinc-600">
                          數量
                          <input
                            type="number"
                            min={0}
                            disabled={!canEdit || busy}
                            value={q}
                            onChange={(e) => {
                              const n = Math.max(0, Math.floor(Number(e.target.value)) || 0);
                              setAddonQty((m) => ({ ...m, [p.id]: n }));
                              if (n === 0) setCreditByProduct((m) => ({ ...m, [p.id]: 0 }));
                            }}
                            className="ml-2 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-right text-zinc-900 disabled:opacity-50"
                          />
                        </label>
                        <label className="text-sm text-zinc-600">
                          購物金折抵（元，此列最多 {formatMoney(lineMaxCents, p.currency)}）
                          <input
                            type="number"
                            min={0}
                            max={lineMaxCents / 100}
                            step="0.01"
                            disabled={!canEdit || busy || q <= 0}
                            value={(() => {
                              if (q <= 0) return "";
                              const c = Math.min(creditCents, lineMaxCents);
                              return c === 0 ? "0" : centsToYuanInputValue(c);
                            })()}
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              if (raw === "") {
                                setCreditByProduct((m) => ({ ...m, [p.id]: 0 }));
                                return;
                              }
                              const yuan = Number.parseFloat(raw.replace(/,/g, ""));
                              if (!Number.isFinite(yuan) || yuan < 0) return;
                              const cents = Math.min(yuanToCents(yuan), lineMaxCents);
                              setCreditByProduct((m) => ({ ...m, [p.id]: cents }));
                            }}
                            className="ml-2 w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-right text-zinc-900 disabled:opacity-50"
                          />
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

      <section className="rounded-2xl border border-zinc-100 bg-zinc-50 p-6">
        <h2 className="text-lg font-medium text-zinc-900">本週期</h2>
        <div className="mt-3 space-y-2 text-sm text-zinc-700">
          <p>
            狀態：<span className="font-semibold">{cycle ? cycleStatusLabel(cycle.status) : "—"}</span>
          </p>
          <p>本期帳務日：{data.cycle_date}</p>
          <p>
            計費區間：{cycle?.period_start} → {cycle?.period_end}
          </p>
        </div>
        {!canEdit && (
          <p className="mt-3 text-sm text-amber-800">
            此週期已確認或已出帳，無法再次編輯加購與折抵。
          </p>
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

      {canEdit && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => void postConfirm(true)}
            disabled={busy}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-2xl border border-zinc-300 bg-white px-6 text-sm font-semibold text-zinc-800 shadow-sm transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "處理中…" : "確認訂單（不加購）"}
          </button>
          <button
            type="button"
            onClick={() => void postConfirm(false)}
            disabled={busy}
            className="inline-flex h-12 flex-1 items-center justify-center rounded-2xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "處理中…" : "加購後確認"}
          </button>
        </div>
      )}
    </div>
  );
}
