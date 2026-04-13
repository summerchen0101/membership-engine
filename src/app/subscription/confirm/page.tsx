import { getOrderById } from "@/lib/payments";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getOrderLineSnapshots } from "@/types/database";
import { SubscriptionConfirmClient } from "./confirm-client";

function sanitizeSummaryError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const normalized = raw.toLowerCase();

  if (
    normalized.includes("<!doctype html") ||
    normalized.includes("bad gateway") ||
    normalized.includes("error code 502")
  ) {
    return "資料服務暫時忙碌，請稍後重新整理再試。";
  }

  return raw;
}

async function getInitialOrderSummary(orderId: string) {
  try {
    const order = await getOrderById(orderId);
    if (!order) {
      return { error: "ORDER_NOT_FOUND" } as const;
    }
    let recipientName = order.recipient_name;
    let recipientPhone = order.recipient_phone;
    if (!recipientName || !recipientPhone) {
      const supabase = createServiceRoleClient();
      const { data: userRow } = await supabase
        .from("users")
        .select("display_name, phone")
        .eq("id", order.user_id)
        .maybeSingle();
      recipientName = recipientName ?? ((userRow?.display_name as string | null) ?? null);
      recipientPhone = recipientPhone ?? ((userRow?.phone as string | null) ?? null);
    }

    const lines = getOrderLineSnapshots(order);
    const planLine = lines.find((line) => line.kind === "subscription_plan");
    const addonLines = lines.filter((line) => line.kind === "addon");
    const logistics = (order.metadata?.logistics as Record<string, unknown> | undefined) ?? undefined;
    const ecpayV2 = (logistics?.ecpay_v2 as Record<string, unknown> | undefined) ?? undefined;
    const tempSelection = (ecpayV2?.temp_selection as Record<string, unknown> | undefined) ?? undefined;

    return {
      id: order.id,
      currency: order.currency,
      total_cents: order.total_cents,
      payment_status: order.payment_status,
      payment_required: order.total_cents > 0 && order.payment_status !== "paid",
      plan_name: planLine?.name ?? "方案",
      plan_price_cents:
        planLine?.line_total_cents ??
        Math.max(0, order.subtotal_cents - addonLines.reduce((sum, line) => sum + line.line_total_cents, 0)),
      addons: addonLines.map((line) => ({
        name: line.name,
        quantity: line.quantity,
        subtotal: line.line_total_cents,
      })),
      credit_applied_cents: order.credit_applied_cents,
      shipping_method: order.shipping_method,
      shipping_carrier: order.shipping_carrier,
      recipient_name: recipientName,
      recipient_phone: recipientPhone,
      shipping_address: order.shipping_address,
      cvs_store_id: order.cvs_store_id,
      cvs_store_name: order.cvs_store_name,
      cvs_store_address: order.cvs_store_address,
      preferred_cvs_subtype:
        typeof tempSelection?.LogisticsSubType === "string"
          ? tempSelection.LogisticsSubType
          : order.shipping_method?.toUpperCase() ?? null,
      logistics_type:
        typeof tempSelection?.LogisticsType === "string"
          ? tempSelection.LogisticsType.toUpperCase()
          : null,
    } as const;
  } catch (error) {
    return { error: sanitizeSummaryError(error) } as const;
  }
}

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
  const initialOrderSummary = orderId ? await getInitialOrderSummary(orderId) : null;

  return (
    <div className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
      <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
      <SubscriptionConfirmClient
        subscriptionId={subscriptionId}
        orderId={orderId}
        initialOrderSummary={initialOrderSummary}
      />
    </div>
  );
}
