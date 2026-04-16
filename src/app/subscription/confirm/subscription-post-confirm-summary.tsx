"use client";

import { formatMoney } from "@/lib/format-money";
import { buildEcpaySelectionRedirectPath } from "@/lib/logistics-v2-shared";
import Link from "next/link";
import { EcpayWaitingOverlay } from "./ecpay-waiting-overlay";
import type { ConfirmedSummary } from "./subscription-flow-shared";
import {
  ecpayRetrySelectionParams,
  logisticsSubtypeCustomerLabel,
  logisticsTypeCustomerLabel,
  subscriptionFlowLogisticsComplete,
} from "./subscription-flow-shared";

/** 訂單已建立、尚未進入專用 shipping path 時的摘要（與步驟 3 文案略有不同）。 */
export function SubscriptionPostConfirmSummaryView({
  summary,
  openEcpayInPopup,
  ecpayWaiting,
  ecpayMode,
  reopenEcpayPopup,
  confirmPaidManually,
}: {
  summary: ConfirmedSummary;
  openEcpayInPopup: (path: string, mode?: import("./use-ecpay-popup").EcpayMode, orderId?: string) => void;
  ecpayWaiting: boolean;
  ecpayMode: import("./use-ecpay-popup").EcpayMode;
  reopenEcpayPopup: () => void;
  confirmPaidManually: () => Promise<void>;
}) {
  const needsPayment = summary.paymentRequired && summary.orderId;
  const logisticsSelected = subscriptionFlowLogisticsComplete(summary);
  const readyToPay = needsPayment && logisticsSelected;

  return (
    <>
      <div className="relative mx-auto flex max-w-[840px] flex-col gap-6">
        <header className="space-y-2">
          <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
            {needsPayment ? "訂單確認完成" : "訂購完成"}
          </p>
          <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
            {readyToPay
              ? "下一步：前往付款"
              : needsPayment
                ? "下一步：收件方式"
                : "已收到你的訂購"}
          </h1>
          <p className="text-base leading-8 text-zinc-500">
            {needsPayment
              ? "訂單已建立，請依序完成收件資訊與付款；付款完成後我們會寄送確認信到你的信箱。"
              : "以下是本次訂購明細。我們已寄送確認信到你的信箱；每月訂購成立前也會再次寄出通知，隨時可停止，不綁約。"}
          </p>
        </header>

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
            訂購明細
          </h2>
          <div className="mt-5 space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-[20px] bg-[#faf7f2] px-5 py-4">
              <div>
                <p className="text-sm font-bold text-zinc-900">
                  {summary.planName}
                </p>
                <p className="mt-1 text-sm text-zinc-500">方案</p>
              </div>
              <p className="text-sm font-bold text-zinc-900">
                {formatMoney(summary.planPriceCents, summary.currency)}
              </p>
            </div>

            {summary.addons.map((addon, index) => (
              <div
                key={`${addon.name}-${index}`}
                className="flex items-start justify-between gap-4 rounded-[20px] border border-[#eee5da] px-5 py-4">
                <div>
                  <p className="text-sm font-bold text-zinc-900">
                    {addon.name}
                  </p>
                  <p className="mt-1 text-sm text-zinc-500">
                    數量 {addon.quantity}
                  </p>
                </div>
                <p className="text-sm font-bold text-zinc-900">
                  {formatMoney(addon.subtotal, summary.currency)}
                </p>
              </div>
            ))}

            {summary.creditAppliedCents > 0 ? (
              <div className="flex items-center justify-between rounded-[20px] border border-emerald-100 bg-emerald-50 px-5 py-4">
                <span className="text-sm font-semibold text-emerald-800">
                  購物金折抵
                </span>
                <span className="text-sm font-bold text-emerald-800">
                  -{" "}
                  {formatMoney(
                    summary.creditAppliedCents,
                    summary.currency,
                  )}
                </span>
              </div>
            ) : null}

            <div className="flex items-center justify-between rounded-[22px] bg-[#f6f1ff] px-5 py-5">
              <span className="text-base font-semibold text-zinc-700">
                總金額
              </span>
              <span className="text-[1.45rem] font-black tracking-[-0.03em] text-[#6351dc]">
                {formatMoney(summary.totalCents, summary.currency)}
              </span>
            </div>
          </div>
        </section>

        {(summary.subscriberName ||
          summary.subscriberPhone ||
          summary.subscriberEmail) && (
          <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
            <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
              訂閱人資訊
            </h2>
            <div className="mt-4 rounded-[20px] bg-[#faf7f2] px-5 py-4 space-y-1 text-sm text-zinc-600">
              {summary.subscriberName && (
                <p>
                  <span className="font-semibold text-zinc-900">姓名：</span>
                  {summary.subscriberName}
                </p>
              )}
              {summary.subscriberPhone && (
                <p>
                  <span className="font-semibold text-zinc-900">電話：</span>
                  {summary.subscriberPhone}
                </p>
              )}
              {summary.subscriberEmail && (
                <p>
                  <span className="font-semibold text-zinc-900">
                    電子郵件：
                  </span>
                  {summary.subscriberEmail}
                </p>
              )}
            </div>
          </section>
        )}

        <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
          <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
            配送與收件
          </h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-[20px] bg-[#faf7f2] px-5 py-4 text-zinc-600">
              <div className="space-y-1 border-b border-dashed border-[#e8e0d5] pb-3">
                <p>
                  <span className="font-semibold text-zinc-900">
                    物流類型：
                  </span>
                  {logisticsTypeCustomerLabel(summary)}
                </p>
                <p>
                  <span className="font-semibold text-zinc-900">
                    物流子類型：
                  </span>
                  {logisticsSubtypeCustomerLabel(
                    summary,
                    logisticsSelected,
                  )}
                </p>
              </div>
              <div className="space-y-1 pt-3">
                <p>
                  <span className="font-semibold text-zinc-900">
                    收件人：
                  </span>
                  {summary.recipientName ?? "—"}
                </p>
                <p>
                  <span className="font-semibold text-zinc-900">電話：</span>
                  {summary.recipientPhone ?? "—"}
                </p>
                {!logisticsSelected ? (
                  <p className="pt-1 font-bold text-amber-900">
                    尚未完成收件方式設定（請於綠界選擇超商或填寫宅配）。
                  </p>
                ) : summary.cvsStoreId?.trim() ? (
                  <div className="space-y-1 pt-1">
                    <p>
                      <span className="font-semibold text-zinc-900">
                        門市：
                      </span>
                      {summary.cvsStoreName ?? "—"}（
                      {summary.cvsStoreId}）
                    </p>
                  </div>
                ) : summary.shippingAddress?.trim() ? (
                  <p className="pt-1">
                    <span className="font-semibold text-zinc-900">
                      地址：
                    </span>
                    {summary.shippingAddress}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {needsPayment && !logisticsSelected ? (
          <div className="rounded-[24px] border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            <p className="font-semibold">請先完成收件方式（超商或宅配）。</p>
            <button
              type="button"
              disabled={!summary.orderId}
              onClick={() => {
                if (!summary.orderId) return;
                const p = ecpayRetrySelectionParams(summary);
                openEcpayInPopup(
                  buildEcpaySelectionRedirectPath(
                    summary.orderId,
                    p.logisticsType,
                    p.method,
                    summary.totalCents,
                  ),
                  "logistics",
                );
              }}
              className="mt-3 inline-flex items-center rounded-full bg-[#6351dc] px-4 py-2 font-semibold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] disabled:cursor-not-allowed disabled:opacity-50">
              前往綠界設定收件方式
            </button>
          </div>
        ) : null}

        {needsPayment && logisticsSelected && (
          <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
            <h2 className="text-[1.35rem] font-black tracking-[-0.03em] text-zinc-900">
              付款
            </h2>
            <div className="mt-4">
              <button
                type="button"
                onClick={() =>
                  openEcpayInPopup(
                    `/api/payments/ecpay/checkout?orderId=${encodeURIComponent(summary.orderId!)}`,
                    "payment",
                    summary.orderId!,
                  )
                }
                className="inline-flex items-center rounded-full bg-[#6351dc] px-4 py-2 font-semibold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
                下一步：前往付款
              </button>
            </div>
          </section>
        )}

        <div className="flex">
          <Link
            href="/subscribe"
            className="inline-flex h-13 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50">
            回首頁
          </Link>
        </div>
      </div>
      <EcpayWaitingOverlay
        open={ecpayWaiting}
        mode={ecpayMode}
        onReopen={reopenEcpayPopup}
        onConfirmPaid={confirmPaidManually}
      />
    </>
  );
}
