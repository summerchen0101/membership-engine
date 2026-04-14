import { EcpayCheckoutPopupButton } from "@/components/EcpayCheckoutPopupButton";
import { formatDateTime } from "@/lib/date-display";
import { formatMoney } from "@/lib/format-money";
import { ensureOrderConfirmationEmail, getOrderById } from "@/lib/payments";
import { shippingCustomerSummaryLines } from "@/lib/shipping-profile";
import { getOrderLineSnapshots } from "@/types/database";
import Link from "next/link";

export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams?: Promise<{ orderId?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const orderId = params?.orderId?.trim();
  const order = orderId ? await getOrderById(orderId) : null;

  // Fallback: ECPay's ReturnURL server-callback may have failed or not yet fired.
  // If the order is already marked paid (set by the callback), ensure the email is sent.
  if (orderId && order?.payment_status === "paid") {
    void ensureOrderConfirmationEmail(orderId).catch((err: unknown) => {
      console.error("[payment/result] fallback email failed", {
        orderId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }
  const lines = order ? getOrderLineSnapshots(order) : [];
  const isPaid = order?.payment_status === "paid";
  const isFailed = order?.payment_status === "failed";
  const ecpay = order?.metadata?.ecpay && typeof order.metadata.ecpay === "object"
    ? (order.metadata.ecpay as Record<string, unknown>)
    : null;
  const shippingBlock = order ? shippingCustomerSummaryLines(order) : null;

  return (
    <div className="mx-auto flex max-w-[920px] flex-col gap-6">
      <section className="overflow-hidden rounded-[32px] border border-[#e8e0d5] bg-white shadow-[0_18px_48px_rgba(36,26,77,0.08)]">
        <div className="bg-[linear-gradient(135deg,#f6f1ff_0%,#fffdfb_55%,#f5efe7_100%)] px-7 py-8 sm:px-10">
          <p className="text-sm font-semibold tracking-[0.18em] text-[#6351dc]">PAYMENT RESULT</p>
          <h1 className="mt-3 text-[2.1rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.5rem]">
            {isPaid ? "付款完成，訂單已成立" : "付款處理中"}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-8 text-zinc-500">
            {isPaid
              ? "我們已收到你的付款，後續會依照訂閱流程安排出貨與通知，也會持續寄送每期確認提醒。"
              : isFailed
                ? "這筆付款尚未完成，你可以重新前往綠界付款，或稍後再次確認付款結果。"
              : "如果你剛完成付款，系統可能還需要幾秒鐘同步狀態；稍後重新整理或再次回到此頁即可確認。"}
          </p>

          <div className="mt-6 inline-flex items-center gap-3 rounded-full bg-white/80 px-5 py-3 shadow-sm">
            <span className={`inline-block h-3 w-3 rounded-full ${isPaid ? "bg-emerald-500" : isFailed ? "bg-rose-500" : "bg-amber-500"}`} />
            <span className="text-sm font-semibold text-zinc-700">
              {isPaid ? "已付款" : isFailed ? "付款失敗" : order ? "待付款 / 同步中" : "查無訂單"}
            </span>
          </div>
        </div>

        <div className="grid gap-6 px-7 py-7 sm:px-10 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="space-y-4">
            <div className="rounded-[24px] bg-[#faf7f2] px-5 py-5">
              <p className="text-xs font-semibold tracking-[0.16em] text-zinc-500">ORDER</p>
              <div className="mt-3 flex items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-lg font-bold text-zinc-900">{order ? order.id.slice(0, 8).toUpperCase() : "—"}</p>
                  <p className="mt-1 text-sm text-zinc-500">
                    {order ? `建立於 ${formatDateTime(order.created_at)}` : "找不到對應訂單"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold tracking-[0.16em] text-zinc-500">TOTAL</p>
                  <p className="mt-1 text-[1.9rem] font-black tracking-[-0.04em] text-[#6351dc]">
                    {order ? formatMoney(order.total_cents, order.currency) : "—"}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#eee5da] px-5 py-5">
              <div className="flex items-center justify-between gap-4 border-b border-[#eee5da] pb-3">
                <span className="text-sm font-semibold text-zinc-500">金流狀態</span>
                <span className="text-sm font-bold text-zinc-900">
                  {isPaid ? "付款成功" : isFailed ? "付款失敗" : order ? "待付款" : "—"}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-zinc-500">綠界交易編號</span>
                <span className="font-mono text-sm font-bold text-zinc-900">
                  {order?.provider_trade_no ?? (typeof ecpay?.trade_no === "string" && ecpay.trade_no ? ecpay.trade_no : "—")}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-zinc-500">商店交易編號</span>
                <span className="font-mono text-sm font-bold text-zinc-900">{order?.merchant_trade_no ?? "—"}</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-zinc-500">付款時間</span>
                <span className="text-sm font-bold text-zinc-900">
                  {order?.paid_at ? formatDateTime(order.paid_at) : typeof ecpay?.payment_date === "string" && ecpay.payment_date ? ecpay.payment_date : "—"}
                </span>
              </div>
            </div>

            {shippingBlock ? (
              <div className="rounded-[24px] border border-[#eee5da] px-5 py-5">
                <p className="text-xs font-semibold tracking-[0.16em] text-zinc-500">配送資訊</p>
                <p className="mt-3 text-sm font-bold text-zinc-900">{shippingBlock.headline}</p>
                <div className="mt-2 space-y-1 text-sm leading-7 text-zinc-600">
                  {shippingBlock.body.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              </div>
            ) : order ? (
              <div className="rounded-[24px] border border-amber-100 bg-amber-50/80 px-5 py-5">
                <p className="text-xs font-semibold tracking-[0.16em] text-amber-800">配送資訊</p>
                <p className="mt-2 text-sm text-amber-900">
                  尚未取得完整配送資料。若剛完成付款，請稍後重新整理；或至訂閱確認頁查看。
                </p>
              </div>
            ) : null}

            {lines.length > 0 ? (
              <div className="rounded-[24px] border border-[#eee5da] px-5 py-5">
                <p className="text-xs font-semibold tracking-[0.16em] text-zinc-500">ITEMS</p>
                <div className="mt-4 space-y-3">
                  {lines.map((line, index) => (
                    <div key={`${line.name}-${index}`} className="flex items-start justify-between gap-4 rounded-[18px] bg-[#fcfaf7] px-4 py-4">
                      <div>
                        <p className="text-sm font-bold text-zinc-900">{line.name}</p>
                        <p className="mt-1 text-sm text-zinc-500">數量 {line.quantity}</p>
                      </div>
                      <p className="text-sm font-bold text-zinc-900">{formatMoney(line.line_total_cents, order?.currency ?? "TWD")}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <section className="space-y-4">
            <div className="rounded-[24px] bg-[#f6f1ff] px-5 py-5">
              <p className="text-xs font-semibold tracking-[0.16em] text-[#7568c7]">NEXT STEP</p>
              <p className="mt-3 text-lg font-bold text-zinc-900">
                {isPaid
                  ? "我們會依訂閱流程安排後續出貨"
                  : isFailed
                    ? "付款尚未完成，可以重新發起付款"
                    : "完成付款後，系統將自動更新訂單狀態"}
              </p>
              <p className="mt-2 text-sm leading-7 text-zinc-600">
                {isPaid
                  ? "後續若有每期確認、出貨或方案異動通知，都會寄到你的會員信箱。"
                  : isFailed
                    ? "若剛剛在綠界操作失敗，重新發起付款會沿用同一筆訂單，不需要重新訂閱。"
                  : "若付款頁已完成，但這裡還沒更新，可以稍後重新整理，或再次點擊付款按鈕回到綠界確認。"}
              </p>
            </div>

            <div className="rounded-[24px] border border-[#eee5da] px-5 py-5">
              <p className="text-xs font-semibold tracking-[0.16em] text-zinc-500">REMINDER</p>
              <ul className="mt-3 space-y-2 text-sm leading-7 text-zinc-600">
                <li>每月訂購成立前，我們都會再寄出通知。</li>
                <li>可隨時停止，不綁約。</li>
                <li>若付款失敗，可回到本頁重新前往綠界付款。</li>
              </ul>
            </div>

            <div className="flex flex-col gap-3">
              {!isPaid && order ? (
                <EcpayCheckoutPopupButton
                  orderId={order.id}
                  className="inline-flex h-13 items-center justify-center rounded-full bg-[#2f9e69] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(47,158,105,0.24)] transition hover:bg-[#27885a]"
                >
                  重新前往綠界付款
                </EcpayCheckoutPopupButton>
              ) : null}
              <Link
                href="/"
                className="inline-flex h-13 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50"
              >
                回到首頁
              </Link>
              <Link
                href="/subscribe"
                className="inline-flex h-13 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]"
              >
                查看其他方案
              </Link>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
