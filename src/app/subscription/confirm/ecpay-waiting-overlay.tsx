"use client";

export function EcpayWaitingOverlay({
  open,
  onDismiss,
}: {
  open: boolean;
  onDismiss?: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black/45 px-6 backdrop-blur-sm"
      role="status"
      aria-live="polite"
      aria-label="綠界處理中">
      <div className="max-w-sm rounded-[24px] border border-white/80 bg-white p-8 text-center shadow-[0_24px_60px_rgba(36,26,77,0.18)]">
        <p className="text-lg font-black tracking-[-0.02em] text-zinc-900">
          已開啟綠界視窗
        </p>
        <p className="mt-3 text-sm leading-7 text-zinc-600">
          請在新視窗完成選店、填寫宅配或付款。完成後該視窗會自動關閉，本頁會顯示下一步。
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          若已關閉綠界視窗但畫面未更新，請按下方重新整理。
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#ded4c7] bg-[#faf7f2] px-6 text-sm font-bold text-zinc-800 transition hover:bg-zinc-100">
            重新整理此頁
          </button>
          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#6351dc] px-6 text-sm font-bold text-white shadow-[0_12px_24px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
              關閉遮罩，繼續此頁
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
