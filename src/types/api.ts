import type {
  Product,
  Subscription,
  SubscriptionCycle,
  SubscriptionDetail,
  SubscriptionPlan,
} from "./database";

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
  address?: string;
  delivery_method?: "home_delivery" | "cvs_pickup";
  cvs_subtype?: "UNIMARTC2C" | "FAMIC2C" | "OKMARTC2C" | null;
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
    x.phone.trim().length > 0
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
  order_id?: string;
  payment_required?: boolean;
}

/** Confirm + replace addon lines + commit per-line credits (cents). */
export interface PostSubscriptionConfirmAddonInput {
  product_id: string;
  quantity: number;
  /** Shopping credit applied to this line, in cents. */
  credit_used?: number;
  credit_used_cents?: number;
}

export interface PostSubscriptionConfirmBody {
  subscription_id: string;
  cycle_id: string;
  addons: PostSubscriptionConfirmAddonInput[];
}

export interface GetSubscriptionConfirmResponse {
  subscription: Subscription;
  plan: SubscriptionPlan;
  cycle_date: string;
  cycle: SubscriptionCycle;
  order_id?: string;
  payment_required?: boolean;
  available_credit_cents: number;
  addon_products: Product[];
  existing_addons: { product_id: string; quantity: number; credit_used_cents: number }[];
}

/** Same shape as `GetSubscriptionConfirmResponse` — used by confirm service / Supabase layer. */
export type GetSubscriptionConfirmPayload = GetSubscriptionConfirmResponse;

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

export interface PostCategoryBody {
  name: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface PutCategoryBody {
  name?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface PostProductBody {
  name: string;
  /** 標準售價（新台幣／元）；API 會換算為分寫入 `price_cents`。 */
  price: number;
  /** 加購價（元）；未送則與 `price` 相同。 */
  addon_price?: number;
  sku?: string;
  currency?: string;
  is_addon_allowed?: boolean;
  category_id?: string | null;
  /** Shown as `active` in DB. */
  is_active?: boolean;
  description?: string | null;
}

export interface PutProductBody {
  name?: string;
  /** 元 → 內部換算為分 */
  price?: number;
  addon_price?: number;
  is_addon_allowed?: boolean;
  category_id?: string | null;
  is_active?: boolean;
}

export interface GetAdminPlansResponse {
  plans: SubscriptionPlan[];
}
