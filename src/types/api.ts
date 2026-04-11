import type { Product, SubscriptionDetail } from "./database";

export interface ApiErrorBody {
  error: string;
  code?: string;
}

export interface PostSubscriptionBody {
  user_id: string;
  plan_id: string;
  /** ISO date — optional override for `next_billing_at` (dev / tests) */
  next_billing_at?: string;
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
