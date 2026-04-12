"use client";

import { formatMoney } from "@/lib/format-money";
import {
  planBenefitNotes,
  planBirthdayCreditCents,
  homepageCardEyebrow,
  homepageOriginalPriceCents,
  homepageSavingsLabel,
  planMemberDayBenefit,
  planMonthlyCreditCents,
} from "@/lib/homepage-plans";
import type { SubscriptionPlan } from "@/types/database";

export type SubscriptionPlanCardProps = {
  plan: SubscriptionPlan;
  selected: boolean;
  recommended?: boolean;
};

/** Visual only — selection is driven by a native `<input type="radio">` + `<label>` in the parent. */
export function SubscriptionPlanCard({ plan, selected, recommended }: SubscriptionPlanCardProps) {
  const packs =
    typeof plan.metadata?.packs_per_month === "number"
      ? Math.floor(plan.metadata.packs_per_month)
      : null;
  const originalPrice = homepageOriginalPriceCents(plan);
  const savings = homepageSavingsLabel(plan);
  const monthlyCredit = planMonthlyCreditCents(plan);
  const birthdayCredit = planBirthdayCreditCents(plan);
  const memberDayBenefit = planMemberDayBenefit(plan);
  const benefitNotes = planBenefitNotes(plan);

  return (
    <div
      className={[
        "relative flex w-full flex-col rounded-[22px] border bg-white px-6 pb-5 pt-5 text-left shadow-[0_10px_24px_rgba(36,26,77,0.06)] transition",
        recommended ? "pt-8" : "",
        selected
          ? "border-[#7568ef] bg-[#f4f1ff] ring-2 ring-[#7568ef]"
          : "border-[#e7e1d8] hover:-translate-y-0.5 hover:border-[#cdc3f9] hover:shadow-[0_18px_40px_rgba(36,26,77,0.12)]",
      ].join(" ")}>
      {recommended && (
        <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6351dc] px-4 py-1 text-xs font-bold text-white">
          最受歡迎
        </span>
      )}
      <span className="text-[0.9rem] font-bold tracking-[-0.02em] text-zinc-500 sm:text-[0.95rem]">
        {homepageCardEyebrow(plan)}
      </span>
      <div className="mt-3 text-[2rem] font-black leading-none tracking-[-0.05em] text-zinc-900 sm:text-[2.25rem]">
        <span className="text-[#6351dc]">{packs ?? "?"}</span>包/月
      </div>
      {originalPrice != null ? (
        <span className="mt-3 text-[0.9rem] font-semibold text-zinc-400 line-through">
          原價 {formatMoney(originalPrice, plan.currency, "zh-TW")}
        </span>
      ) : (
        <span className="mt-3 text-[0.9rem] font-semibold text-zinc-400">
          {plan.description ?? plan.name}
        </span>
      )}
      <span className="mt-1 text-[0.95rem] font-black tracking-[-0.02em] text-[#6351dc] sm:text-[1rem]">
        ↓ 省 {savings ?? formatMoney(plan.price_cents, plan.currency, "zh-TW")}
      </span>
      <div className="mt-4 space-y-1.5 border-t border-[#ece5da] pt-4 text-[0.8rem] font-medium text-zinc-500">
        <p>
          每月購物金：
          {monthlyCredit != null
            ? formatMoney(monthlyCredit, plan.currency, "zh-TW")
            : "—"}
        </p>
        <p>
          生日禮金：
          {birthdayCredit != null
            ? formatMoney(birthdayCredit, plan.currency, "zh-TW")
            : "—"}
        </p>
        <p className="truncate">會員日：{memberDayBenefit ?? "—"}</p>
        {benefitNotes ? (
          <p className="line-clamp-2 text-zinc-400">{benefitNotes}</p>
        ) : null}
      </div>
    </div>
  );
}
