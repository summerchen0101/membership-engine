import { getOrderById } from "@/lib/payments";
import { redirect } from "next/navigation";
import { SubscriptionConfirmClient } from "../confirm/confirm-client";

export const dynamic = "force-dynamic";

function truthyQuery(v: string | undefined): boolean {
  return v === "1" || v?.toLowerCase() === "true" || v?.toLowerCase() === "yes";
}

export default async function SubscriptionShippingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const subscriptionIdRaw = params.subscription_id ?? params.subscriptionId;
  const orderIdRaw = params.orderId;
  const logisticsDoneRaw = params.logisticsDone;
  const paidReturnRaw = params.paidReturn;
  const subscriptionId = Array.isArray(subscriptionIdRaw)
    ? (subscriptionIdRaw[0] ?? "")
    : (subscriptionIdRaw ?? "");
  const orderId = Array.isArray(orderIdRaw) ? (orderIdRaw[0] ?? "") : (orderIdRaw ?? "");
  const logisticsDoneParam = Array.isArray(logisticsDoneRaw)
    ? logisticsDoneRaw[0]
    : logisticsDoneRaw;
  const paidReturnParam = Array.isArray(paidReturnRaw) ? paidReturnRaw[0] : paidReturnRaw;

  if (!orderId.trim()) {
    if (subscriptionId.trim()) {
      redirect(`/subscription/review?subscriptionId=${encodeURIComponent(subscriptionId.trim())}`);
    }
    redirect("/subscribe");
  }

  const order = await getOrderById(orderId.trim());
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

  const resolvedSubscriptionId = subscriptionId || order.subscription_id || "";
  if (order.payment_status === "paid") {
    const qs = new URLSearchParams({
      orderId: order.id,
    });
    if (resolvedSubscriptionId) qs.set("subscriptionId", resolvedSubscriptionId);
    redirect(`/subscription/complete?${qs.toString()}`);
  }

  const stripLogisticsQueryFromUrl =
    truthyQuery(logisticsDoneParam) || truthyQuery(paidReturnParam);

  return (
    <div className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
      <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
      <SubscriptionConfirmClient
        subscriptionId={resolvedSubscriptionId}
        orderId={order.id}
        orderLandingPhase="review_pay"
        initialOrderSummary={null}
        stripLogisticsDoneFromUrl={stripLogisticsQueryFromUrl}
      />
    </div>
  );
}
