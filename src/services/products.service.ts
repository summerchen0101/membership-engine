import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type { Product } from "@/types/database";

/** Active catalog with category join (sorted). */
export function listPublicProducts(): Product[] {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().listPublicProducts();
}

/** Only products that may be attached as add-ons for a cycle. */
export function listAddonProducts(): Product[] {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().listAddonProducts();
}

export function createProduct(input: {
  name: string;
  sku?: string;
  price_cents: number;
  addon_price_cents?: number;
  currency?: string;
  is_addon_allowed?: boolean;
  category_id?: string | null;
  is_active?: boolean;
  description?: string | null;
}): Product {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().createProduct(input);
}

export function updateProduct(
  id: string,
  patch: {
    name?: string;
    price_cents?: number;
    addon_price_cents?: number;
    is_addon_allowed?: boolean;
    category_id?: string | null;
    active?: boolean;
    is_active?: boolean;
  },
): Product | null {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().updateProduct(id, patch);
}
