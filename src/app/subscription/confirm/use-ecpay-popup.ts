"use client";

import { ECPAY_POPUP_FEATURES, ECPAY_POPUP_NAME } from "@/lib/ecpay-popup";
import { useCallback, useEffect, useRef, useState } from "react";

export type EcpayMode = "logistics" | "payment";

export function useEcpayPopup(opts?: {
  /** 付款成功後自動呼叫（由外部決定要 reload 還是更新 state） */
  onPaymentConfirmed?: () => void;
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

  /** 開始付款輪詢：每 4 秒 call order summary，paid 後觸發 callback */
  const startPaymentPolling = useCallback(
    (orderId: string) => {
      clearPaymentPoll();
      paymentPollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/summary`);
          if (!res.ok) return;
          const data = (await res.json()) as { payment_status?: string };
          if (data.payment_status === "paid") {
            clearAll();
            setEcpayWaiting(false);
            opts?.onPaymentConfirmed?.();
          }
        } catch {
          // 靜默忽略，下次繼續 poll
        }
      }, 4000);
    },
    [clearAll, clearPaymentPoll, opts],
  );

  /** 開始監視 popup 是否關閉（logistics 模式或 payment 模式都需要） */
  const startPopupClosePoll = useCallback(
    (w: Window) => {
      clearPopupClosePoll();
      popupClosePollRef.current = setInterval(() => {
        try {
          if (w.closed) {
            clearAll();
            setEcpayWaiting(false);
          }
        } catch {
          clearAll();
          setEcpayWaiting(false);
        }
      }, 450);
    },
    [clearAll, clearPopupClosePoll],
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
        // popup 被擋住 → 直接跳轉
        window.location.assign(url);
        return;
      }
      popupRef.current = w;
      setEcpayWaiting(true);
      clearAll();
      startPopupClosePoll(w);
      if (mode === "payment" && orderId) {
        startPaymentPolling(orderId);
      }
    },
    [clearAll, startPopupClosePoll, startPaymentPolling],
  );

  /** 重新開啟上次的視窗（popup 被使用者關掉但尚未完成時） */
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
    startPopupClosePoll(w);
    if (ecpayMode === "payment" && ecpayOrderId) {
      startPaymentPolling(ecpayOrderId);
    }
  }, [clearAll, ecpayMode, ecpayOrderId, startPopupClosePoll, startPaymentPolling]);

  /** 使用者點「我已完成付款」→ 手動觸發一次 status check */
  const confirmPaidManually = useCallback(async () => {
    if (!ecpayOrderId) {
      window.location.reload();
      return;
    }
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(ecpayOrderId)}/summary`);
      if (res.ok) {
        const data = (await res.json()) as { payment_status?: string };
        if (data.payment_status === "paid") {
          clearAll();
          setEcpayWaiting(false);
          opts?.onPaymentConfirmed?.();
          return;
        }
      }
    } catch {
      // ignore
    }
    // 若 API 還沒更新 → reload 讓 server 重新取資料
    window.location.reload();
  }, [clearAll, ecpayOrderId, opts]);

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
