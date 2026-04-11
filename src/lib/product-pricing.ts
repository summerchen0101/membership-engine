import type { Product } from "@/types/database";

/** Unit price for subscription add-on rows (DB column `addon_price_cents`, fallback to `price_cents`). */
export function addonUnitPriceCents(p: Product): number {
  return p.addon_price_cents > 0 ? p.addon_price_cents : p.price_cents;
}
