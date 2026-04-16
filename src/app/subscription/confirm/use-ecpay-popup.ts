"use client";

import { ECPAY_POPUP_FEATURES, ECPAY_POPUP_NAME } from "@/lib/ecpay-popup";
import { useCallback, useEffect, useRef, useState } from "react";

export function useEcpayPopup() {
  const [ecpayWaiting, setEcpayWaiting] = useState(false);
  const ecpayPopupPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearEcpayPopupPoll = useCallback(() => {
    if (ecpayPopupPollRef.current) {
      clearInterval(ecpayPopupPollRef.current);
      ecpayPopupPollRef.current = null;
    }
  }, []);

  const dismissEcpayWaiting = useCallback(() => {
    clearEcpayPopupPoll();
    setEcpayWaiting(false);
  }, [clearEcpayPopupPoll]);

  const openEcpayInPopup = useCallback(
    (path: string) => {
      const url =
        path.startsWith("http://") || path.startsWith("https://")
          ? path
          : `${window.location.origin}${path.startsWith("/") ? path : `/${path}`}`;
      const w = window.open(url, ECPAY_POPUP_NAME, ECPAY_POPUP_FEATURES);
      if (!w) {
        window.location.assign(url);
        return;
      }
      setEcpayWaiting(true);
      clearEcpayPopupPoll();
      ecpayPopupPollRef.current = setInterval(() => {
        try {
          if (w.closed) {
            clearEcpayPopupPoll();
            setEcpayWaiting(false);
          }
        } catch {
          clearEcpayPopupPoll();
          setEcpayWaiting(false);
        }
      }, 450);
    },
    [clearEcpayPopupPoll],
  );

  useEffect(() => () => clearEcpayPopupPoll(), [clearEcpayPopupPoll]);

  return {
    openEcpayInPopup,
    ecpayWaiting,
    dismissEcpayWaiting,
  };
}
