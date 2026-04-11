import { formatMoney } from "@/lib/format-money";
import { subscriptionStatusLabel } from "@/lib/admin-ui-labels";
import { formatDateTime, formatDateYmd } from "@/lib/date-display";
import type { AdminSubscriptionDetail } from "@/types/admin";
import Link from "next/link";

type Props = { subscription: AdminSubscriptionDetail };

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-zinc-100 py-3 last:border-b-0">
      <span className="text-sm text-zinc-500">{label}</span>
      <span className="text-sm font-medium text-zinc-900 text-right">{value}</span>
    </div>
  );
}

export function SubscriptionDetailCard({ subscription }: Props) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.24em] text-violet-600">SUBSCRIPTION</p>
        <h2 className="mt-3 text-2xl font-semibold text-zinc-900">{subscription.plan_name}</h2>
        <p className="mt-2 inline-flex rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
          {subscriptionStatusLabel(subscription.status)}
        </p>

        <div className="mt-6">
          <InfoRow label="訂閱時間" value={formatDateTime(subscription.started_at)} />
          <InfoRow label="本期建單日" value={formatDateYmd(subscription.current_billing_at)} />
          <InfoRow label="下期建單日" value={formatDateYmd(subscription.next_billing_at)} />
          <InfoRow label="加購品項" value={subscription.addon_summary} />
        </div>

        <div className="mt-6 rounded-2xl bg-zinc-50 p-4">
          <p className="text-xs font-semibold tracking-[0.2em] text-zinc-500">ADD-ONS</p>
          {subscription.addon_items.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-500">本期沒有加購商品。</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm text-zinc-700">
              {subscription.addon_items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold tracking-[0.24em] text-violet-600">MEMBER</p>
        <h2 className="mt-3 text-2xl font-semibold text-zinc-900">{subscription.user_name}</h2>
        <p className="mt-1 text-sm text-zinc-500">{subscription.user_email ?? "—"}</p>

        <div className="mt-6">
          <InfoRow label="電話" value={subscription.user_phone ?? "—"} />
          <InfoRow label="地址" value={subscription.user_address ?? "—"} />
          <InfoRow label="目前購物金" value={formatMoney(subscription.user_credit_balance_cents, "TWD")} />
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/admin/members?q=${encodeURIComponent(subscription.user_email ?? subscription.user_name)}`}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
          >
            查看會員
          </Link>
          <Link
            href="/admin/subscriptions"
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            返回訂閱列表
          </Link>
        </div>
      </section>
    </div>
  );
}
