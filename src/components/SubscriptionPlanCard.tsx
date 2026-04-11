"use client";

import { formatMoney } from "@/lib/format-money";
import {
  homepageCardEyebrow,
  homepageOriginalPriceCents,
  homepageSavingsLabel,
} from "@/lib/homepage-plans";
import type { SubscriptionPlan } from "@/types/database";

export type SubscriptionPlanCardProps = {
  plan: SubscriptionPlan;
  selected: boolean;
  recommended?: boolean;
  packsLabel: string;
  onSelect: () => void;
};

export function SubscriptionPlanCard({
  plan,
  selected,
  recommended,
  onSelect,
}: SubscriptionPlanCardProps) {
  const packs =
    typeof plan.metadata?.packs_per_month === "number" ? Math.floor(plan.metadata.packs_per_month) : null;
  const originalPrice = homepageOriginalPriceCents(plan);
  const savings = homepageSavingsLabel(plan);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={[
        "relative flex w-full flex-col rounded-[24px] border bg-white px-5 pb-4 pt-5 text-left shadow-[0_12px_30px_rgba(36,26,77,0.06)] transition",
        recommended ? "pt-8" : "",
        selected
          ? "border-[#7568ef] bg-[#f4f1ff] ring-2 ring-[#7568ef]"
          : "border-[#e7e1d8] hover:-translate-y-0.5 hover:border-[#cdc3f9] hover:shadow-[0_18px_40px_rgba(36,26,77,0.12)]",
      ].join(" ")}
    >
      {recommended && (
        <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6351dc] px-4 py-1 text-xs font-semibold text-white">
          最受歡迎
        </span>
      )}
      <span className="text-sm font-semibold text-zinc-500">{homepageCardEyebrow(plan)}</span>
      <div className="mt-3 flex items-end gap-2">
        <span className="text-[2.1rem] font-black tracking-[-0.04em] text-[#6351dc]">{packs ?? "?"}</span>
        <span className="pb-1 text-[1.15rem] font-black tracking-[-0.02em] text-zinc-900">每月配送數量（包）</span>
      </div>
      {originalPrice != null ? (
        <span className="mt-2 text-base font-semibold text-zinc-400 line-through">
          原價 {formatMoney(originalPrice, plan.currency, "zh-TW")}
        </span>
      ) : (
        <span className="mt-2 text-sm font-semibold text-zinc-400">{plan.description ?? plan.name}</span>
      )}
      <span className="mt-1 text-lg font-black text-[#6351dc]">
        ↓ 省 {savings ?? formatMoney(plan.price_cents, plan.currency, "zh-TW")}
      </span>
    </button>
  );
}
