import type { Product, SubscriptionDetail, SubscriptionPlan } from "./database";

export interface ApiErrorBody {
  error: string;
  code?: string;
}

/** Legacy: known `user_id` + `plan_id`. */
export interface PostSubscriptionBodyLegacy {
  user_id: string;
  plan_id: string;
  next_billing_at?: string;
}

/** Landing checkout: profile + `plan_id`. */
export interface PostSubscriptionBodyCheckout {
  plan_id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  next_billing_at?: string;
}

export type PostSubscriptionBody = PostSubscriptionBodyLegacy | PostSubscriptionBodyCheckout;

export function isCheckoutSubscriptionBody(
  b: PostSubscriptionBody,
): b is PostSubscriptionBodyCheckout {
  if (!b || typeof b !== "object" || typeof (b as PostSubscriptionBodyCheckout).plan_id !== "string")
    return false;
  const x = b as unknown as Record<string, unknown>;
  return (
    typeof x.email === "string" &&
    x.email.trim().length > 0 &&
    typeof x.name === "string" &&
    x.name.trim().length > 0 &&
    typeof x.phone === "string" &&
    x.phone.trim().length > 0 &&
    typeof x.address === "string" &&
    x.address.trim().length > 0
  );
}

export interface GetSubscriptionPlansResponse {
  plans: SubscriptionPlan[];
}

export interface PostSubscriptionResponse {
  subscription_id: string;
}

export type GetSubscriptionResponse = SubscriptionDetail;

export interface PostConfirmBody {
  cycle_id: string;
  /** Optional: apply credits up to this amount (MVP: clamped to balance & subtotal) */
  credit_to_apply_cents?: number;
}

export interface PostConfirmResponse {
  cycle_id: string;
  status: "confirmed";
}

export interface PostAddonBody {
  cycle_id: string;
  product_id: string;
  quantity: number;
}

export interface PostAddonResponse {
  addon: {
    id: string;
    product_id: string;
    quantity: number;
    unit_price_cents: number;
  };
}

export interface GetProductsResponse {
  products: Product[];
}
