import { ensureOrderConfirmationEmail, getOrderById } from "@/lib/payments";
import { SubscriptionConfirmClient } from "./confirm-client";

export const dynamic = "force-dynamic";

export default async function SubscriptionConfirmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const subscriptionIdRaw = params.subscription_id ?? params.subscriptionId;
  const orderIdRaw = params.orderId;
  const logisticsDoneRaw = params.logisticsDone;
  const paidReturnRaw = params.paidReturn;
  const subscriptionId = Array.isArray(subscriptionIdRaw) ? subscriptionIdRaw[0] ?? "" : subscriptionIdRaw ?? "";
  const orderId = Array.isArray(orderIdRaw) ? orderIdRaw[0] ?? "" : orderIdRaw ?? "";
  const logisticsDoneParam = Array.isArray(logisticsDoneRaw) ? logisticsDoneRaw[0] : logisticsDoneRaw;
  const paidReturnParam = Array.isArray(paidReturnRaw) ? paidReturnRaw[0] : paidReturnRaw;
  const truthyQuery = (v: string | undefined) =>
    v === "1" || v?.toLowerCase() === "true" || v?.toLowerCase() === "yes";
  /** 綠界物流／金流 popup 回傳後可能帶 `logisticsDone` 或 `paidReturn`；自網址列移除避免重複處理。 */
  const stripLogisticsQueryFromUrl =
    truthyQuery(logisticsDoneParam) || truthyQuery(paidReturnParam);

  if (orderId) {
    const order = await getOrderById(orderId);
    if (!order) {
      return (
        <div className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
          <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
          <SubscriptionConfirmClient
            subscriptionId={subscriptionId}
            orderId={orderId}
            orderLandingPhase={null}
            initialOrderSummary={{ error: "找不到訂單" }}
          />
        </div>
      );
    }

    const phase = order.payment_status === "paid" ? ("complete" as const) : ("review_pay" as const);
    const resolvedSubscriptionId = subscriptionId || order.subscription_id || "";

    if (phase === "complete") {
      void ensureOrderConfirmationEmail(orderId).catch((err: unknown) => {
        console.error("[subscription/confirm] paid-order email fallback failed", {
          orderId,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }

    return (
      <div className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
        <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
        <SubscriptionConfirmClient
          subscriptionId={resolvedSubscriptionId}
          orderId={orderId}
          orderLandingPhase={phase}
          initialOrderSummary={null}
          stripLogisticsDoneFromUrl={stripLogisticsQueryFromUrl}
        />
      </div>
    );
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
      <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
      <SubscriptionConfirmClient
        subscriptionId={subscriptionId}
        orderId=""
        orderLandingPhase={null}
        initialOrderSummary={null}
      />
    </div>
  );
}
