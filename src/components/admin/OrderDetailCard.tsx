import type { ReactNode } from "react";
import { EcpayCheckoutPopupButton } from "@/components/EcpayCheckoutPopupButton";
import { formatMoney } from "@/lib/format-money";
import {
  fulfillmentStatusLabel,
  orderOperationalStatusLabel,
  paymentStatusLabel,
} from "@/lib/admin-ui-labels";
import { shippingAdminShippingLabel } from "@/lib/shipping-profile";
import { formatDateTime, formatDateYmd } from "@/lib/date-display";
import type { AdminOrderDetail } from "@/types/admin";

type Props = { order: AdminOrderDetail };

export function OrderDetailCard({ order }: Props) {
  const recipientName = order.recipient_name ?? order.user.display_name ?? "—";
  const recipientEmail = order.recipient_email ?? order.user.email ?? "—";
  const recipientPhone = order.recipient_phone ?? order.user.phone ?? "—";
  /** 超商取貨不應顯示 shipping_address（歷史資料可能誤寫入門市／流程字串，與宅配收件地址混淆） */
  const shippingAddress =
    order.shipping_carrier === "ecpay_cvs"
      ? "—"
      : (order.shipping_address?.trim() || order.user.address?.trim() || "—");
  const canRetryPayment = order.total_cents > 0 && order.payment_status !== "paid";
  const canPrintEcpaySlip = order.shipping_carrier === "ecpay_cvs";

  return (
    <div className="space-y-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      {canRetryPayment ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-emerald-900">這筆訂單尚未完成付款</p>
            <p className="mt-1 text-sm text-emerald-800">
              可直接重新前往綠界付款，不需要重新建立訂單。
            </p>
          </div>
          <EcpayCheckoutPopupButton
            orderId={order.id}
            className="inline-flex items-center justify-center rounded-full bg-[#2f9e69] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_24px_rgba(47,158,105,0.22)] transition hover:bg-[#27885a]"
          >
            前往付款
          </EcpayCheckoutPopupButton>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-100 bg-zinc-50/80 p-5">
          <h3 className="text-xs font-semibold tracking-[0.14em] text-zinc-500">訂單 / 金流資訊</h3>
          <dl className="mt-4 space-y-3 text-sm">
            <InfoRow label="訂單編號" value={<span className="font-mono">{order.id}</span>} />
            <InfoRow label="訂單狀態" value={orderOperationalStatusLabel(order.order_status)} />
            <InfoRow label="金流狀態" value={paymentStatusLabel(order.payment_status)} />
            <InfoRow label="建立時間" value={formatDateTime(order.created_at)} />
            <InfoRow label="付款請求時間" value={formatDateTime(order.payment_requested_at)} />
            <InfoRow label="付款時間" value={formatDateTime(order.paid_at)} />
            <InfoRow label="付款方式" value={order.payment_method ?? "—"} />
            <InfoRow label="金流服務" value={order.payment_provider ?? "—"} />
            <InfoRow label="商店交易編號" value={order.merchant_trade_no ?? "—"} mono />
            <InfoRow label="金流交易編號" value={order.provider_trade_no ?? "—"} mono />
            <InfoRow label="回調狀態" value={order.provider_callback_status ?? "—"} />
            <InfoRow label="回調時間" value={formatDateTime(order.provider_callback_at)} />
            <InfoRow label="付款失敗時間" value={formatDateTime(order.payment_failed_at)} />
            <InfoRow label="付款失敗原因" value={order.payment_failure_reason ?? "—"} />
            <InfoRow label="付款嘗試次數" value={String(order.payment_attempt_count ?? 0)} />
            <InfoRow label="最近付款請求" value={formatDateTime(order.last_payment_attempt_at)} />
            <InfoRow
              label="金額摘要"
              value={
                <span>
                  小計 {formatMoney(order.subtotal_cents, order.currency)} · 折抵{" "}
                  {formatMoney(order.credit_applied_cents, order.currency)} · 應付{" "}
                  <span className="font-semibold">{formatMoney(order.total_cents, order.currency)}</span>
                </span>
              }
            />
            <InfoRow label="付款金額" value={formatMoney(order.payment_amount_cents, order.currency)} />
            <InfoRow label="已退款" value={formatMoney(order.refunded_amount_cents, order.currency)} />
            <InfoRow label="退款時間" value={formatDateTime(order.refunded_at)} />
            <InfoRow
              label="帳務期間"
              value={
                order.billing_period_start || order.billing_period_end
                  ? `${formatDateYmd(order.billing_period_start)} → ${formatDateYmd(order.billing_period_end)}`
                  : "—"
              }
            />
          </dl>
        </section>

        <section className="rounded-2xl border border-zinc-100 bg-white p-5">
          <h3 className="text-xs font-semibold tracking-[0.14em] text-zinc-500">收件 / 物流資訊</h3>
          {canPrintEcpaySlip ? (
            <div className="mt-4 flex justify-end">
              <a
                href={`/api/admin/logistics/ecpay/print?orderId=${encodeURIComponent(order.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full bg-[#6351dc] px-4 py-2 text-sm font-bold text-white shadow-[0_12px_24px_rgba(99,81,220,0.22)] transition hover:bg-[#5543d4]"
              >
                列印託運單
              </a>
            </div>
          ) : null}
          <dl className="mt-4 space-y-3 text-sm">
            <InfoRow label="會員" value={order.user.display_name ?? "—"} />
            <InfoRow label="會員信箱" value={order.user.email ?? "—"} />
            <InfoRow label="收件人" value={recipientName} />
            <InfoRow label="收件信箱" value={recipientEmail} />
            <InfoRow label="收件電話" value={recipientPhone} />
            <InfoRow
              label="收件地址"
              value={<span className="whitespace-pre-wrap">{shippingAddress}</span>}
            />
            <InfoRow label="物流狀態" value={fulfillmentStatusLabel(order.fulfillment_status)} />
            <InfoRow label="物流方式" value={shippingAdminShippingLabel(order)} />
            <InfoRow
              label="內部 carrier / method"
              value={
                <span className="font-mono text-xs text-zinc-500">
                  {(order.shipping_carrier ?? "—") + " / " + (order.shipping_method ?? "—")}
                </span>
              }
            />
            <InfoRow label="出貨單號" value={order.shipment_no ?? "—"} mono />
            <InfoRow label="追蹤號碼" value={order.tracking_number ?? "—"} mono />
            <InfoRow label="出貨時間" value={formatDateTime(order.shipped_at)} />
            <InfoRow label="送達時間" value={formatDateTime(order.delivered_at)} />
            <InfoRow label="退貨申請時間" value={formatDateTime(order.return_requested_at)} />
            <InfoRow label="退回時間" value={formatDateTime(order.returned_at)} />
          </dl>
          {(order.cvs_store_name || order.cvs_store_id) ? (
            <div className="mt-5 rounded-xl bg-zinc-50 p-4">
              <p className="text-xs font-semibold tracking-[0.14em] text-zinc-500">超商資訊</p>
              <dl className="mt-3 space-y-2 text-sm">
                <InfoRow label="門市代碼" value={order.cvs_store_id ?? "—"} mono />
                <InfoRow label="門市名稱" value={order.cvs_store_name ?? "—"} />
              </dl>
            </div>
          ) : null}
        </section>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-zinc-100 bg-white p-5">
          <h3 className="text-xs font-semibold text-zinc-500">商品明細</h3>
          <ul className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-100">
            {order.lines.map((line, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm"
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

        <div className="rounded-2xl border border-zinc-100 bg-white p-5">
          <h3 className="text-xs font-semibold text-zinc-500">回調 / 備註</h3>
          <dl className="mt-3 space-y-3 text-sm">
            <InfoRow label="系統回調狀態" value={order.provider_callback_status ?? "—"} />
            <InfoRow label="系統回調時間" value={formatDateTime(order.provider_callback_at)} />
            <InfoRow label="付款失敗原因" value={order.payment_failure_reason ?? "—"} />
          </dl>
        </div>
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

function InfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-3 last:border-none last:pb-0">
      <dt className="shrink-0 text-zinc-500">{label}</dt>
      <dd className={`text-right text-zinc-900 ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  );
}
