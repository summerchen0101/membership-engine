import { getOrderById } from "@/lib/payments";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SubscriptionConfirmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const subscriptionIdRaw = params.subscription_id ?? params.subscriptionId;
  const orderIdRaw = params.orderId;
  const subscriptionId = Array.isArray(subscriptionIdRaw) ? subscriptionIdRaw[0] ?? "" : subscriptionIdRaw ?? "";
  const orderId = Array.isArray(orderIdRaw) ? orderIdRaw[0] ?? "" : orderIdRaw ?? "";

  if (orderId) {
    const order = await getOrderById(orderId);
    if (!order) redirect("/subscribe");
    const resolvedSubscriptionId = subscriptionId || order.subscription_id || "";
    const qs = new URLSearchParams();
    qs.set("orderId", orderId);
    if (resolvedSubscriptionId) qs.set("subscriptionId", resolvedSubscriptionId);
    if (params.logisticsDone) qs.set("logisticsDone", Array.isArray(params.logisticsDone) ? (params.logisticsDone[0] ?? "1") : params.logisticsDone);
    if (params.paidReturn) qs.set("paidReturn", Array.isArray(params.paidReturn) ? (params.paidReturn[0] ?? "1") : params.paidReturn);
    if (order.payment_status === "paid") {
      redirect(`/subscription/complete?${qs.toString()}`);
    }
    redirect(`/subscription/shipping?${qs.toString()}`);
  }

  if (subscriptionId.trim()) {
    redirect(`/subscription/review?subscriptionId=${encodeURIComponent(subscriptionId.trim())}`);
  }
  redirect("/subscribe");
}
