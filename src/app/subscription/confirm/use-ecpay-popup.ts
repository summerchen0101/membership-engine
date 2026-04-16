"use client";

import type { PaymentStatus } from "@/types/database";
import { ECPAY_POPUP_FEATURES, ECPAY_POPUP_NAME } from "@/lib/ecpay-popup";
import { useCallback, useEffect, useRef, useState } from "react";

export type EcpayMode = "logistics" | "payment";

export function useEcpayPopup(opts?: {
  /** 付款成功後自動呼叫（由外部決定要 reload 還是更新 state） */
  onPaymentConfirmed?: () => void;
  /** 非即時付款（payment_status=pending）時導向完成頁變體，不再顯示全螢幕等待 */
  onPaymentPendingNavigate?: (orderId: string) => void;
}) {
  const [ecpayWaiting, setEcpayWaiting] = useState(false);
  const [ecpayMode, setEcpayMode] = useState<EcpayMode>("logistics");
  const [ecpayOrderId, setEcpayOrderId] = useState<string | null>(null);

  /** ref 儲存上次開啟的 URL，供「重新開啟」使用 */
  const lastUrlRef = useRef<string | null>(null);
  /** ref 儲存目前的 popup window handle */
  const popupRef = useRef<Window | null>(null);

  const popupClosePollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const paymentPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPopupClosePoll = useCallback(() => {
    if (popupClosePollRef.current) {
      clearInterval(popupClosePollRef.current);
      popupClosePollRef.current = null;
    }
  }, []);

  const clearPaymentPoll = useCallback(() => {
    if (paymentPollRef.current) {
      clearInterval(paymentPollRef.current);
      paymentPollRef.current = null;
    }
  }, []);

  const clearAll = useCallback(() => {
    clearPopupClosePoll();
    clearPaymentPoll();
  }, [clearPopupClosePoll, clearPaymentPoll]);

  const dismissEcpayWaiting = useCallback(() => {
    clearAll();
    setEcpayWaiting(false);
  }, [clearAll]);

  const applyPaymentSuccess = useCallback(() => {
    clearAll();
    setEcpayWaiting(false);
    opts?.onPaymentConfirmed?.();
  }, [clearAll, opts]);

  const exitToPaymentPendingPage = useCallback(
    (orderId: string) => {
      clearAll();
      setEcpayWaiting(false);
      opts?.onPaymentPendingNavigate?.(orderId);
    },
    [clearAll, opts],
  );

  /** 開始付款輪詢：每 4 秒 call order summary */
  const startPaymentPolling = useCallback(
    (orderId: string) => {
      clearPaymentPoll();
      const tick = async () => {
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/summary`);
          if (!res.ok) return;
          const data = (await res.json()) as { payment_status?: PaymentStatus };
          const st = data.payment_status;
          if (st === "paid") {
            applyPaymentSuccess();
          } else if (st === "pending") {
            exitToPaymentPendingPage(orderId);
          }
        } catch {
          // 靜默忽略，下次繼續 poll
        }
      };
      void tick();
      paymentPollRef.current = setInterval(() => {
        void tick();
      }, 4000);
    },
    [applyPaymentSuccess, clearPaymentPoll, exitToPaymentPendingPage],
  );

  const onPaymentPopupClosed = useCallback(
    async (orderId: string) => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/summary`);
        if (res.ok) {
          const data = (await res.json()) as { payment_status?: PaymentStatus };
          const st = data.payment_status;
          if (st === "paid") {
            applyPaymentSuccess();
            return;
          }
          if (st === "pending") {
            exitToPaymentPendingPage(orderId);
            return;
          }
        }
      } catch {
        // 僅關閉遮罩
      }
      clearPaymentPoll();
      setEcpayWaiting(false);
    },
    [applyPaymentSuccess, clearPaymentPoll, exitToPaymentPendingPage],
  );

  /** 開始監視 popup 是否關閉 */
  const startPopupClosePoll = useCallback(
    (w: Window, ctx: { mode: EcpayMode; orderId: string | null }) => {
      clearPopupClosePoll();
      popupClosePollRef.current = setInterval(() => {
        try {
          if (w.closed) {
            clearPopupClosePoll();
            if (ctx.mode === "payment" && ctx.orderId) {
              void onPaymentPopupClosed(ctx.orderId);
            } else {
              clearPaymentPoll();
              setEcpayWaiting(false);
            }
          }
        } catch {
          clearPopupClosePoll();
          if (ctx.mode === "payment" && ctx.orderId) {
            void onPaymentPopupClosed(ctx.orderId);
          } else {
            clearAll();
            setEcpayWaiting(false);
          }
        }
      }, 450);
    },
    [clearAll, clearPaymentPoll, clearPopupClosePoll, onPaymentPopupClosed],
  );

  const openEcpayInPopup = useCallback(
    (path: string, mode: EcpayMode = "logistics", orderId?: string) => {
      const url =
        path.startsWith("http://") || path.startsWith("https://")
          ? path
          : `${window.location.origin}${path.startsWith("/") ? path : `/${path}`}`;

      lastUrlRef.current = url;
      setEcpayMode(mode);
      setEcpayOrderId(orderId ?? null);

      const w = window.open(url, ECPAY_POPUP_NAME, ECPAY_POPUP_FEATURES);
      if (!w) {
        window.location.assign(url);
        return;
      }
      popupRef.current = w;
      setEcpayWaiting(true);
      clearAll();
      startPopupClosePoll(w, { mode, orderId: orderId ?? null });
      if (mode === "payment" && orderId) {
        startPaymentPolling(orderId);
      }
    },
    [clearAll, startPopupClosePoll, startPaymentPolling],
  );

  const reopenEcpayPopup = useCallback(() => {
    const url = lastUrlRef.current;
    if (!url) return;
    const w = window.open(url, ECPAY_POPUP_NAME, ECPAY_POPUP_FEATURES);
    if (!w) {
      window.location.assign(url);
      return;
    }
    popupRef.current = w;
    setEcpayWaiting(true);
    clearAll();
    startPopupClosePoll(w, { mode: ecpayMode, orderId: ecpayOrderId });
    if (ecpayMode === "payment" && ecpayOrderId) {
      startPaymentPolling(ecpayOrderId);
    }
  }, [clearAll, ecpayMode, ecpayOrderId, startPopupClosePoll, startPaymentPolling]);

  const confirmPaidManually = useCallback(async () => {
    if (!ecpayOrderId) {
      window.location.reload();
      return;
    }
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(ecpayOrderId)}/summary`);
      if (res.ok) {
        const data = (await res.json()) as { payment_status?: PaymentStatus };
        const st = data.payment_status;
        if (st === "paid") {
          applyPaymentSuccess();
          return;
        }
        if (st === "pending") {
          exitToPaymentPendingPage(ecpayOrderId);
          return;
        }
      }
    } catch {
      // ignore
    }
    window.location.reload();
  }, [applyPaymentSuccess, ecpayOrderId, exitToPaymentPendingPage]);

  useEffect(() => () => clearAll(), [clearAll]);

  return {
    openEcpayInPopup,
    reopenEcpayPopup,
    confirmPaidManually,
    ecpayWaiting,
    ecpayMode,
    dismissEcpayWaiting,
  };
}
