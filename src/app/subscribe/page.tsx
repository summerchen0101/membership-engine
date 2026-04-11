"use client";

import { SubscriptionPlanCard } from "@/components/SubscriptionPlanCard";
import { SubscribeForm } from "@/components/SubscribeForm";
import type { GetSubscriptionPlansResponse } from "@/types/api";
import type { SubscriptionPlan } from "@/types/database";
import Link from "next/link";
import { useEffect, useState } from "react";

function packsLabel(plan: SubscriptionPlan): string {
  const n = plan.metadata?.packs_per_month;
  if (typeof n === "number") return `${n} packs / month`;
  return plan.billing_interval;
}

export default function SubscribePage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/subscription-plans");
        if (!res.ok) throw new Error("無法載入方案");
        const data = (await res.json()) as GetSubscriptionPlansResponse;
        if (cancelled) return;
        setPlans(data.plans);
      } catch {
        if (!cancelled) setLoadError("無法載入訂閱方案，請重新整理。");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (plans.length === 0) return;
    setSelectedPlanId((cur) => {
      if (cur && plans.some((p) => p.id === cur)) return cur;
      const rec = plans.find((p) => p.metadata?.recommended === true) ?? plans[0];
      return rec?.id ?? null;
    });
  }, [plans]);

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-white px-4 py-12">
      <div className="mx-auto max-w-3xl space-y-10">
        <header className="space-y-2 text-center sm:text-left">
          <p className="text-sm font-semibold text-violet-600">Subscribe</p>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">選擇訂閱方案</h1>
          <p className="text-sm text-zinc-600">選擇每月包數、填寫聯絡方式後即可開始訂閱。</p>
          <Link
            href="/"
            className="inline-block text-sm font-medium text-violet-600 underline-offset-4 hover:underline"
          >
            ← 回首頁
          </Link>
        </header>

        {loadError ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {loadError}
          </p>
        ) : plans.length === 0 ? (
          <p className="text-sm text-zinc-500">載入方案中…</p>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              {plans.map((plan) => (
                <SubscriptionPlanCard
                  key={plan.id}
                  plan={plan}
                  selected={plan.id === selectedPlanId}
                  recommended={plan.metadata?.recommended === true}
                  packsLabel={packsLabel(plan)}
                  onSelect={() => setSelectedPlanId(plan.id)}
                />
              ))}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-zinc-900">基本資料</h2>
              <p className="mt-1 text-sm text-zinc-500">訂閱確認與出貨將以此聯絡您。</p>
              <div className="mt-6">
                <SubscribeForm selectedPlanId={selectedPlanId} />
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
