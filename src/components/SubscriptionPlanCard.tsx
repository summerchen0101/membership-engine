"use client";

import { billingIntervalLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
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
  packsLabel,
  onSelect,
}: SubscriptionPlanCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={[
        "relative flex w-full flex-col rounded-2xl border p-5 text-left shadow-sm transition",
        recommended ? "pt-7" : "",
        selected
          ? "border-violet-500 bg-violet-50 ring-2 ring-violet-500"
          : "border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50/80",
      ].join(" ")}
    >
      {recommended && (
        <span className="absolute -top-2.5 left-4 rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-semibold text-white">
          推薦
        </span>
      )}
      <span className="text-sm font-medium text-zinc-500">{packsLabel}</span>
      <span className="mt-1 text-lg font-semibold text-zinc-900">{plan.name}</span>
      {plan.description ? (
        <span className="mt-1 text-sm text-zinc-600">{plan.description}</span>
      ) : null}
      <span className="mt-4 text-2xl font-bold text-zinc-900">
        {formatMoney(plan.price_cents, plan.currency)}
        <span className="ml-1 text-sm font-normal text-zinc-500">／{billingIntervalLabel(plan.billing_interval)}</span>
      </span>
    </button>
  );
}
