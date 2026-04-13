import { ensureOrderConfirmationEmail, getOrderById } from "@/lib/payments";
import {
  buildEcpaySelectionRedirectPath,
  hasCompletedEcpayLogisticsSelection,
  isHomeEcpayCommittedOnOrder,
} from "@/lib/logistics-v2-shared";
import { normalizeEcpayLogisticsSubType } from "@/lib/ecpay-logistics-codes";
import { deriveShippingProfile } from "@/lib/shipping-profile";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Order } from "@/types/database";
import { redirect } from "next/navigation";
import { SubscriptionConfirmClient } from "./confirm-client";

export const dynamic = "force-dynamic";

/** 超商：未選店前導向綠界；宅配：未完成綠界選單前導向綠界（metadata 或訂單 carrier+地址 判斷）。 */
async function getPendingEcpayLogisticsRedirectPath(order: Order): Promise<string | null> {
  /** 已付款：不再導向綠界物流（完成頁不應再進選店／宅配表單）。 */
  if (order.payment_status === "paid") {
    return null;
  }

  const shippingProfile = deriveShippingProfile(order);
  const hasCvsStore = shippingProfile.hasCvsStore;

  let cvsPickup = false;
  let cvsMethod = normalizeEcpayLogisticsSubType(null, "CVS");
  let homeMethod = normalizeEcpayLogisticsSubType(null, "HOME");
  if (order.subscription_id) {
    const supabase = createServiceRoleClient();
    const { data: sub } = await supabase
      .from("subscriptions")
      .select("metadata")
      .eq("id", order.subscription_id)
      .maybeSingle();
    const d = (sub?.metadata as Record<string, unknown> | undefined)?.delivery;
    if (d && typeof d === "object") {
      const rec = d as Record<string, unknown>;
      if (rec.type === "cvs_pickup") {
        cvsPickup = true;
        const st = rec.cvs_subtype;
        if (typeof st === "string" && st.trim()) cvsMethod = normalizeEcpayLogisticsSubType(st, "CVS");
      }
      const hm = rec.home_subtype ?? rec.carrier_subtype;
      if (typeof hm === "string" && hm.trim()) homeMethod = normalizeEcpayLogisticsSubType(hm, "HOME");
    }
  }

  const looksCvsOrder =
    cvsPickup ||
    shippingProfile.logisticsType === "CVS" ||
    order.shipping_carrier === "ecpay_cvs" ||
    /C2C|CVS|UNIMART|FAMI|OKMART/i.test(order.shipping_method ?? "");

  const carrier = (order.shipping_carrier ?? "").toLowerCase();
  const looksHomeOrder =
    !looksCvsOrder &&
    (shippingProfile.logisticsType === "HOME" ||
      order.shipping_method?.toLowerCase() === "home_delivery" ||
      carrier === "tcat" ||
      carrier === "post" ||
      carrier === "ecpay_home");

  if (looksCvsOrder && !hasCvsStore) {
    /** client-return 已寫入 ecpay_v2 但 create/query 失敗時可能尚無 cvs_store_id 欄位，避免無限回綠界。 */
    if (hasCompletedEcpayLogisticsSelection(order)) {
      return null;
    }
    return buildEcpaySelectionRedirectPath(order.id, "CVS", cvsMethod, order.total_cents);
  }
  const homeLogisticsDone =
    hasCompletedEcpayLogisticsSelection(order) ||
    isHomeEcpayCommittedOnOrder(order) ||
    shippingProfile.hasHomeAddress;
  if (looksHomeOrder && !homeLogisticsDone) {
    return buildEcpaySelectionRedirectPath(order.id, "HOME", homeMethod, order.total_cents);
  }
  return null;
}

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
  /** 金流 OrderResultURL 成功時帶 paidReturn=1，略過物流 redirect（ReturnURL 可能尚未寫入 paid）。 */
  const skipLogisticsRedirect =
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
    if (!skipLogisticsRedirect) {
      const logisticsRedirect = await getPendingEcpayLogisticsRedirectPath(order);
      if (logisticsRedirect) redirect(logisticsRedirect);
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
          stripLogisticsDoneFromUrl={skipLogisticsRedirect}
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
