"use client";

import { useEffect, useState } from "react";
import { SubscriptionStep3ReviewView } from "../confirm/subscription-step3-review-view";
import type { ConfirmedSummary, OrderSummaryResponse } from "../confirm/subscription-flow-shared";
import { mapOrderSummaryToConfirmed } from "../confirm/subscription-flow-shared";
import { useEcpayPopup } from "../confirm/use-ecpay-popup";

/** 綠界物流回跳後：訂單摘要、收件與付款。 */
export function SubscriptionShippingClient({
  subscriptionId,
  orderId,
  initialOrderSummary,
  stripLogisticsDoneFromUrl = false,
}: {
  subscriptionId: string;
  orderId: string;
  initialOrderSummary:
    | (OrderSummaryResponse & { error?: undefined })
    | { error: string }
    | null;
  stripLogisticsDoneFromUrl?: boolean;
}) {
  const [confirmedSummary, setConfirmedSummary] =
    useState<ConfirmedSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const { openEcpayInPopup, ecpayWaiting, ecpayMode, reopenEcpayPopup, confirmPaidManually } = useEcpayPopup({
    onPaymentConfirmed: () => window.location.reload(),
    onPaymentPendingNavigate: (pendingOrderId) => {
      const qs = new URLSearchParams({
        orderId: pendingOrderId,
        paymentPending: "1",
      });
      if (subscriptionId.trim()) qs.set("subscriptionId", subscriptionId.trim());
      window.location.assign(`/subscription/complete?${qs.toString()}`);
    },
  });

  useEffect(() => {
    if (!stripLogisticsDoneFromUrl || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has("logisticsDone")) {
      url.searchParams.delete("logisticsDone");
      changed = true;
    }
    if (url.searchParams.has("paidReturn")) {
      url.searchParams.delete("paidReturn");
      changed = true;
    }
    if (!changed) return;
    const q = url.searchParams.toString();
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${q ? `?${q}` : ""}${url.hash}`,
    );
  }, [stripLogisticsDoneFromUrl]);

  useEffect(() => {
    if (initialOrderSummary && "error" in initialOrderSummary) {
      setError(initialOrderSummary.error ?? "發生錯誤");
    }
  }, [initialOrderSummary]);

  useEffect(() => {
    if (!orderId.trim()) return;
    let cancelled = false;
    (async () => {
      setSummaryLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId.trim())}/summary`,
        );
        if (!res.ok) throw new Error(await res.text());
        const json = (await res.json()) as OrderSummaryResponse;
        if (cancelled) return;
        setConfirmedSummary(mapOrderSummaryToConfirmed(json));
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "訂單摘要載入失敗");
      } finally {
        if (!cancelled) setSummaryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (summaryLoading || (!confirmedSummary && !error)) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-white/70 bg-white/80 p-8 text-zinc-600 shadow-[0_18px_50px_rgba(36,26,77,0.08)] backdrop-blur">
        載入訂單資料中…
      </div>
    );
  }

  if (!confirmedSummary && error) {
    return (
      <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-red-200 bg-red-50 p-8 text-red-800 shadow-[0_18px_50px_rgba(36,26,77,0.08)]">
        {error}
      </div>
    );
  }

  if (confirmedSummary) {
    return (
      <SubscriptionStep3ReviewView
        summary={confirmedSummary}
        openEcpayInPopup={openEcpayInPopup}
        ecpayWaiting={ecpayWaiting}
        ecpayMode={ecpayMode}
        reopenEcpayPopup={reopenEcpayPopup}
        confirmPaidManually={confirmPaidManually}
      />
    );
  }

  return null;
}
