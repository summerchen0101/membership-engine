const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[\d\s\-+()]{8,24}$/;

export type CheckoutFieldErrors = Partial<
  Record<"name" | "email" | "phone" | "address" | "plan_id" | "delivery_method", string>
>;

export function validateCheckoutFields(input: {
  plan_id: string;
  name: string;
  phone: string;
  email: string;
  address?: string;
  delivery_method?: "home_delivery" | "cvs_pickup";
}): CheckoutFieldErrors {
  const errors: CheckoutFieldErrors = {};
  if (!input.plan_id?.trim()) errors.plan_id = "請選擇方案";
  if (!input.name?.trim() || input.name.trim().length < 2) errors.name = "請填寫姓名（至少 2 字）";
  if (!input.email?.trim() || !EMAIL_RE.test(input.email.trim())) errors.email = "請填寫有效 Email";
  if (!input.phone?.trim() || !PHONE_RE.test(input.phone.trim())) errors.phone = "請填寫有效電話（8 碼以上）";
  if (input.delivery_method !== "home_delivery" && input.delivery_method !== "cvs_pickup") {
    errors.delivery_method = "請選擇配送方式";
  }
  if (input.delivery_method === "home_delivery" && (!input.address?.trim() || input.address.trim().length < 4)) {
    errors.address = "請填寫完整地址";
  }
  return errors;
}

export function validateCheckoutFieldsServer(input: {
  plan_id: string;
  name: string;
  phone: string;
  email: string;
  address?: string;
  delivery_method?: "home_delivery" | "cvs_pickup";
}): string | null {
  const e = validateCheckoutFields(input);
  const first = e.plan_id ?? e.name ?? e.email ?? e.phone ?? e.delivery_method ?? e.address;
  return first ?? null;
}
