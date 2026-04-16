"use client";

import type { EcpayMode } from "./use-ecpay-popup";

function Spinner() {
  return (
    <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center">
      <svg
        className="h-10 w-10 animate-spin text-[#6351dc]"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        aria-hidden>
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        />
      </svg>
    </div>
  );
}

export function EcpayWaitingOverlay({
  open,
  mode = "logistics",
  onReopen,
  onConfirmPaid,
}: {
  open: boolean;
  mode?: EcpayMode;
  /** 重新開啟綠界視窗 */
  onReopen?: () => void;
  /** 使用者點「我已完成付款」（僅金流模式） */
  onConfirmPaid?: () => void;
}) {
  if (!open) return null;

  const isPayment = mode === "payment";

  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black/50 px-6 backdrop-blur-sm"
      role="status"
      aria-live="polite"
      aria-label={isPayment ? "付款處理中" : "綠界處理中"}>
      <div className="w-full max-w-sm rounded-[28px] border border-white/80 bg-white p-8 text-center shadow-[0_24px_60px_rgba(36,26,77,0.22)]">

        <Spinner />

        {/* 標題 */}
        <p className="text-lg font-black tracking-[-0.02em] text-zinc-900">
          {isPayment ? "請在新視窗完成付款" : "請在新視窗完成收件設定"}
        </p>

        {/* 說明 */}
        <p className="mt-3 text-sm leading-7 text-zinc-600">
          {isPayment
            ? "綠界視窗已開啟，請完成付款流程。付款成功後本頁會自動更新。"
            : "綠界視窗已開啟，請完成超商選店或宅配填寫。完成後本頁會自動顯示下一步。"}
        </p>

        {/* 備援提示 */}
        <p className="mt-2 text-xs text-zinc-400">
          若視窗未開啟或不小心關閉，請點下方「重新開啟視窗」。
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {onReopen && (
            <button
              type="button"
              onClick={onReopen}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
              重新開啟視窗
            </button>
          )}

          {isPayment && onConfirmPaid && (
            <button
              type="button"
              onClick={() => void onConfirmPaid()}
              className="inline-flex h-11 items-center justify-center rounded-full border border-[#6351dc] bg-white px-6 text-sm font-bold text-[#6351dc] transition hover:bg-[#f5f3ff]">
              我已完成付款
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
