import { formatMoney } from "@/lib/format-money";
import { orderStatusLabel } from "@/lib/admin-ui-labels";
import { formatDateYmd } from "@/lib/date-display";
import type { AdminOrderDetail } from "@/types/admin";

type Props = { order: AdminOrderDetail };

export function OrderDetailCard({ order }: Props) {
  return (
    <div className="space-y-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold text-zinc-500">顧客</h3>
          <p className="mt-1 font-medium text-zinc-900">{order.user.display_name ?? "—"}</p>
          <p className="text-sm text-zinc-600">{order.user.email ?? "—"}</p>
          <p className="text-sm text-zinc-600">{order.user.phone ?? "—"}</p>
          <p className="mt-2 text-sm text-zinc-600 whitespace-pre-wrap">{order.user.address ?? "—"}</p>
        </div>
        <div>
          <h3 className="text-xs font-semibold text-zinc-500">訂單</h3>
          <p className="mt-1 text-sm">
            狀態 <span className="font-medium">{orderStatusLabel(order.status)}</span>
          </p>
          <p className="text-sm">
            小計 {formatMoney(order.subtotal_cents, order.currency)} · 折抵{" "}
            {formatMoney(order.credit_applied_cents, order.currency)} · 應付{" "}
            <span className="font-semibold">{formatMoney(order.total_cents, order.currency)}</span>
          </p>
          <p className="text-sm text-zinc-500">建立 {formatDateYmd(order.created_at)}</p>
          {order.shipped_at ? (
            <p className="text-sm text-zinc-500">
              已出貨 {formatDateYmd(order.shipped_at)} · 追蹤 {order.tracking_number ?? "—"}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-zinc-500">明細（含加購）</h3>
        <ul className="mt-2 divide-y divide-zinc-100 rounded-lg border border-zinc-100">
          {order.lines.map((line, i) => (
            <li
              key={i}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <span>
                <span className="font-medium">{line.name}</span>
                {line.sku ? (
                  <span className="ml-2 text-zinc-500">({line.sku})</span>
                ) : null}
                <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-600">
                  {line.kind === "addon" ? "加購" : "方案"}
                </span>
              </span>
              <span className="text-zinc-600">
                ×{line.quantity} @ {formatMoney(line.unit_price_cents, order.currency)} ={" "}
                {formatMoney(line.line_total_cents, order.currency)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {order.addon_lines.length > 0 ? (
        <div>
          <h3 className="text-xs font-semibold text-violet-600">加購摘要</h3>
          <ul className="mt-2 text-sm text-zinc-700">
            {order.addon_lines.map((line, i) => (
              <li key={i}>
                {line.name} × {line.quantity} — {formatMoney(line.line_total_cents, order.currency)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
