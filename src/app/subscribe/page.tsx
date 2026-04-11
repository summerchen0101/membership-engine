"use client";

import { SubscriptionPlanCard } from "@/components/SubscriptionPlanCard";
import { SubscribeForm } from "@/components/SubscribeForm";
import { formatMoney } from "@/lib/format-money";
import {
  homepageOriginalPriceCents,
  isHomepageRecommended,
  planBenefitNotes,
  planBirthdayCreditCents,
  planMemberDayBenefit,
  planMonthlyCreditCents,
  pickHomepagePlans,
} from "@/lib/homepage-plans";
import type { GetSubscriptionPlansResponse } from "@/types/api";
import type { SubscriptionPlan } from "@/types/database";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function SubscribePage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [planQuery, setPlanQuery] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const next = new URLSearchParams(window.location.search).get("plan");
    setPlanQuery(next?.trim() || null);
  }, []);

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
      if (planQuery) {
        const matched = plans.find((p) => p.id === planQuery || p.slug === planQuery);
        if (matched) return matched.id;
      }
      if (cur && plans.some((p) => p.id === cur)) return cur;
      const rec = plans.find((p) => p.metadata?.recommended === true) ?? plans[0];
      return rec?.id ?? null;
    });
  }, [plans, planQuery]);

  const displayPlans = pickHomepagePlans(plans, 3);
  const selectedPlan = displayPlans.find((plan) => plan.id === selectedPlanId) ?? null;
  const maxSavings = displayPlans
    .map((plan) => {
      const original = homepageOriginalPriceCents(plan);
      return original != null && original > plan.price_cents
        ? original - plan.price_cents
        : 0;
    })
    .sort((a, b) => b - a)[0];

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
      <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
      <div className="pointer-events-none absolute bottom-14 right-6 grid grid-cols-5 gap-2 opacity-60 sm:right-10">
        {Array.from({ length: 25 }).map((_, i) => (
          <span key={i} className="h-2.5 w-2.5 rounded-full bg-[#cabef5]" />
        ))}
      </div>

      <div className="relative mx-auto max-w-[1040px] space-y-8">
        <header className="flex items-center justify-between gap-4">
          <p className='text-[1.9rem] font-semibold tracking-tight text-[#3c3b37] [font-family:"Iowan_Old_Style","Palatino_Linotype","Book_Antiqua",Georgia,serif]'>
            Nuts &amp; Co.
            <span className="ml-3 text-lg font-semibold text-zinc-400 [font-family:var(--font-geist-sans)]">
              堅果之間。
            </span>
          </p>
          <Link href="/" className="text-sm font-medium text-zinc-500 transition hover:text-zinc-900">
            回首頁
          </Link>
        </header>

        <section className="relative overflow-hidden rounded-full bg-[#6351dc] px-5 py-2.5 text-[0.95rem] font-semibold text-white shadow-[0_18px_40px_rgba(99,81,220,0.22)]">
          <span>✦ 月訂制專屬方案</span>
        </section>

        <section className="max-w-4xl">
          <p className="text-lg font-semibold tracking-tight text-[#6351dc] sm:text-[1.75rem]">健康習慣，輕鬆養成</p>
          <h1 className="mt-7 max-w-3xl text-[2.95rem] font-black leading-[0.98] tracking-[-0.045em] text-[#171717] sm:text-[4rem]">
            每天吃堅果，
            <br />
            比你想的<span className="text-[#6351dc]">更省</span>
          </h1>
          <p className="mt-6 max-w-2xl text-[1.05rem] font-semibold leading-8 text-zinc-500 sm:text-[1.45rem] sm:leading-8">
            訂閱即省最高 {maxSavings ? formatMoney(maxSavings, "TWD", "zh-TW") : "驚喜折扣"}，再享額外加贈
            <br className="hidden sm:block" />
            輕享包每月到府，無壓力養成好習慣
          </p>
        </section>

        {loadError ? (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{loadError}</p>
        ) : plans.length === 0 ? (
          <p className="text-sm text-zinc-500">載入方案中…</p>
        ) : (
          <>
            <section className="grid gap-3 lg:grid-cols-3">
              {displayPlans.map((plan) => (
                <SubscriptionPlanCard
                  key={plan.id}
                  plan={plan}
                  selected={plan.id === selectedPlanId}
                  recommended={isHomepageRecommended(plan)}
                  onSelect={() => setSelectedPlanId(plan.id)}
                />
              ))}
            </section>

            <div className="flex flex-col items-start gap-5">
              <a
                href="#subscribe-form"
                className="inline-flex items-center justify-center rounded-full bg-[#6351dc] px-8 py-4 text-[1.9rem] font-black tracking-tight text-white shadow-[0_18px_40px_rgba(99,81,220,0.28)] transition hover:bg-[#5543d4]"
              >
                立即訂閱 →
              </a>
              <p className="text-base font-semibold text-zinc-400">訂購3個月，額外再贈 2–10 包</p>
            </div>

            <section
              id="subscribe-form"
              className="grid gap-6 rounded-[32px] border border-white/60 bg-white/70 p-5 shadow-[0_18px_50px_rgba(36,26,77,0.08)] backdrop-blur md:grid-cols-[1.1fr_0.9fr] md:p-8"
            >
              <div className="space-y-4">
                <p className="text-sm font-semibold tracking-[0.18em] text-[#6351dc]">CHECKOUT</p>
                <h2 className="text-3xl font-black tracking-[-0.04em] text-zinc-900">完成資料，開始你的月訂計畫</h2>
                <p className="text-base leading-7 text-zinc-500">
                  選好方案後填寫聯絡資訊，我們會依照下一個訂閱週期建立訂單，之後可在確認頁加購商品與套用購物金。
                </p>
                <div className="rounded-[24px] bg-[#f6f1ff] px-5 py-5">
                  <p className="text-xs font-semibold tracking-[0.18em] text-zinc-400">目前選擇</p>
                  <p className="mt-2 text-2xl font-black text-[#6351dc]">
                    {selectedPlan ? selectedPlan.name : "尚未選擇方案"}
                  </p>
                  <p className="mt-2 text-sm text-zinc-500">
                    {selectedPlan
                      ? `${typeof selectedPlan.metadata?.packs_per_month === "number" ? selectedPlan.metadata.packs_per_month : "未設定"}包/月`
                      : "點上方方案卡即可切換。"}
                  </p>
                  {selectedPlan?.description ? (
                    <p className="mt-3 text-sm leading-6 text-zinc-500">{selectedPlan.description}</p>
                  ) : null}
                  {selectedPlan ? (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl bg-white/70 px-4 py-3">
                        <p className="text-xs font-semibold tracking-[0.14em] text-zinc-400">每月購物金</p>
                        <p className="mt-1 text-lg font-bold text-zinc-900">
                          {planMonthlyCreditCents(selectedPlan) != null
                            ? formatMoney(planMonthlyCreditCents(selectedPlan)!, selectedPlan.currency, "zh-TW")
                            : "—"}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/70 px-4 py-3">
                        <p className="text-xs font-semibold tracking-[0.14em] text-zinc-400">生日禮金</p>
                        <p className="mt-1 text-lg font-bold text-zinc-900">
                          {planBirthdayCreditCents(selectedPlan) != null
                            ? formatMoney(planBirthdayCreditCents(selectedPlan)!, selectedPlan.currency, "zh-TW")
                            : "—"}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white/70 px-4 py-3 sm:col-span-2">
                        <p className="text-xs font-semibold tracking-[0.14em] text-zinc-400">會員日福利</p>
                        <p className="mt-1 text-base font-semibold text-zinc-900">
                          {planMemberDayBenefit(selectedPlan) ?? "—"}
                        </p>
                      </div>
                      {planBenefitNotes(selectedPlan) ? (
                        <div className="rounded-2xl bg-white/70 px-4 py-3 sm:col-span-2">
                          <p className="text-xs font-semibold tracking-[0.14em] text-zinc-400">方案福利說明</p>
                          <p className="mt-1 text-sm leading-6 text-zinc-600">
                            {planBenefitNotes(selectedPlan)}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="rounded-[28px] border border-[#ece4d9] bg-white p-5 md:p-6">
                <SubscribeForm
                  selectedPlanId={selectedPlanId}
                  selectedPlanName={selectedPlan?.name ?? null}
                />
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
