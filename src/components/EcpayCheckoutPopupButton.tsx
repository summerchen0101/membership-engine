"use client";

import { ECPAY_POPUP_FEATURES, ECPAY_POPUP_NAME } from "@/lib/ecpay-popup";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  orderId: string;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
};

/**
 * Opens ECPay checkout in the same popup profile as subscription confirm (docs: popup-based payment).
 */
export function EcpayCheckoutPopupButton({
  orderId,
  children,
  className,
  "aria-label": ariaLabel,
}: Props) {
  const [waiting, setWaiting] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPoll(), [clearPoll]);

  const href = `/api/payments/ecpay/checkout?orderId=${encodeURIComponent(orderId)}`;

  const onClick = useCallback(() => {
    const url = `${window.location.origin}${href}`;
    const w = window.open(url, ECPAY_POPUP_NAME, ECPAY_POPUP_FEATURES);
    if (!w) {
      window.location.assign(url);
      return;
    }
    setWaiting(true);
    clearPoll();
    pollRef.current = setInterval(() => {
      try {
        if (w.closed) {
          clearPoll();
          setWaiting(false);
        }
      } catch {
        clearPoll();
        setWaiting(false);
      }
    }, 450);
  }, [clearPoll, href]);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={waiting}
      className={className}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}
