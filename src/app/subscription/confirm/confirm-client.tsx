"use client";

import { DEMO_SUBSCRIPTION_ID } from "@/lib/demo";
import type { GetProductsResponse, GetSubscriptionResponse } from "@/types/api";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function formatTwd(cents: number) {
  return new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function SubscriptionConfirmClient() {
  const search = useSearchParams();
  const subscriptionId = search.get("subscriptionId") ?? DEMO_SUBSCRIPTION_ID;

  const [detail, setDetail] = useState<GetSubscriptionResponse | null>(null);
  const [products, setProducts] = useState<GetProductsResponse["products"]>([]);
  const [addonQty, setAddonQty] = useState<Record<string, number>>({});
  const [creditInput, setCreditInput] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [subRes, prodRes] = await Promise.all([
        fetch(`/api/subscription/${subscriptionId}`),
        fetch("/api/products"),
      ]);
      if (!subRes.ok) throw new Error(await subRes.text());
      if (!prodRes.ok) throw new Error(await prodRes.text());
      const subJson = (await subRes.json()) as GetSubscriptionResponse;
      const prodJson = (await prodRes.json()) as GetProductsResponse;
      setDetail(subJson);
      setProducts(prodJson.products);
      const initial: Record<string, number> = {};
      for (const row of prodJson.products) initial[row.id] = 0;
      if (subJson.pending_cycle) {
        for (const a of subJson.pending_cycle.addons) {
          initial[a.product_id] = a.quantity;
        }
      }
      setAddonQty(initial);
    } catch (e) {
      setError(e instanceof Error ? e.message : "載入失敗");
    } finally {
      setLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = detail?.pending_cycle;
  const balance = detail?.credits?.balance_cents ?? 0;

  const addonPreviewTotal = useMemo(() => {
    let sum = 0;
    for (const p of products) {
      const q = addonQty[p.id] ?? 0;
      sum += p.price_cents * q;
    }
    return sum;
  }, [products, addonQty]);

  const handleSaveAddons = async () => {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      for (const p of products) {
        const q = addonQty[p.id] ?? 0;
        const res = await fetch("/api/subscription/addon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cycle_id: pending.id,
            product_id: p.id,
            quantity: q,
          }),
        });
        if (!res.ok) throw new Error(await res.text());
      }
      setMessage("加購已更新");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "加購失敗");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      for (const p of products) {
        const q = addonQty[p.id] ?? 0;
        const res = await fetch("/api/subscription/addon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cycle_id: pending.id, product_id: p.id, quantity: q }),
        });
        if (!res.ok) throw new Error(await res.text());
      }

      const res = await fetch("/api/subscription/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycle_id: pending.id,
          credit_to_apply_cents: Math.min(balance, Math.max(0, creditInput)),
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      setMessage("已確認此週期訂單");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "確認失敗");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
        載入中…
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
        {error ?? "找不到訂閱"}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-violet-600 dark:text-violet-400">Membership Engine</p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          訂單確認
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          在出貨前可確認本週期內容、使用購物金，或加購商品。若未操作，系統將於扣款日自動確認。
        </p>
        <Link
          href="/"
          className="inline-flex text-sm font-medium text-violet-600 underline-offset-4 hover:underline dark:text-violet-400"
        >
          回到首頁
        </Link>
      </header>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">訂閱方案</h2>
        <div className="mt-4 space-y-1">
          <p className="text-base font-medium">{detail.plan.name}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{detail.plan.description}</p>
          <p className="pt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
            {formatTwd(detail.plan.price_cents)}
            <span className="ml-2 text-sm font-normal text-zinc-500">/ {detail.plan.billing_interval}</span>
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">購物金</h2>
        <p className="mt-3 text-3xl font-semibold text-emerald-700 dark:text-emerald-400">
          {formatTwd(balance)}
        </p>
        {pending && (
          <label className="mt-4 block text-sm text-zinc-600 dark:text-zinc-400">
            本次折抵（元，可為 0）
            <input
              type="number"
              min={0}
              max={Math.floor(balance / 100)}
              value={Math.floor(creditInput / 100)}
              onChange={(e) => setCreditInput(Math.max(0, Number(e.target.value) || 0) * 100)}
              className="mt-2 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-zinc-900 outline-none ring-violet-500 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
          </label>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">可加購商品</h2>
          <span className="text-sm text-zinc-500">預估加購小計 {formatTwd(addonPreviewTotal)}</span>
        </div>
        <ul className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
          {products.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-zinc-900 dark:text-zinc-50">{p.name}</p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">{p.description}</p>
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{formatTwd(p.price_cents)}</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="text-sm text-zinc-600 dark:text-zinc-400">
                  數量
                  <input
                    type="number"
                    min={0}
                    value={addonQty[p.id] ?? 0}
                    onChange={(e) =>
                      setAddonQty((m) => ({
                        ...m,
                        [p.id]: Math.max(0, Math.floor(Number(e.target.value)) || 0),
                      }))
                    }
                    className="ml-2 w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-right text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>
        {pending && (
          <button
            type="button"
            onClick={() => void handleSaveAddons()}
            disabled={busy}
            className="mt-4 w-full rounded-xl border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-900"
          >
            僅更新加購
          </button>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">本週期狀態</h2>
        {!pending && (
          <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
            目前沒有待確認的週期（可能已確認、已出帳，或尚未進入確認視窗）。下次帳務日前{" "}
            {detail.subscription.confirmation_lead_days} 天會再次開啟。
          </p>
        )}
        {pending && (
          <div className="mt-3 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
            <p>
              狀態：<span className="font-semibold">{pending.status}</span>
            </p>
            <p>帳務日（ISO）：{pending.billing_at}</p>
            <p>週期：{pending.period_start} → {pending.period_end}</p>
          </div>
        )}
      </section>

      {message && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      )}

      {pending && (
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={busy}
          className="inline-flex h-12 items-center justify-center rounded-2xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "處理中…" : "確認訂單"}
        </button>
      )}
    </div>
  );
}
