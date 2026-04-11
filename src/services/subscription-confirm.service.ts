import { sbGetSubscriptionConfirmPayload, sbSubmitSubscriptionConfirm } from "@/lib/supabase/sb-confirm";
import type { GetSubscriptionConfirmPayload, PostSubscriptionConfirmBody } from "@/types/api";

export type { GetSubscriptionConfirmPayload } from "@/types/api";

export interface SubscriptionConfirmAddonLine {
  product_id: string;
  quantity: number;
  credit_used_cents: number;
}

export async function getSubscriptionConfirmPayload(
  subscriptionId: string,
): Promise<GetSubscriptionConfirmPayload> {
  return sbGetSubscriptionConfirmPayload(subscriptionId);
}

export async function submitSubscriptionConfirm(
  body: PostSubscriptionConfirmBody,
): Promise<{ cycle_id: string; status: "confirmed" }> {
  return sbSubmitSubscriptionConfirm(body);
}
