import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import {
  sbCreateProduct,
  sbListAddonProducts,
  sbListPublicProducts,
  sbUpdateProduct,
} from "@/lib/supabase/sb-catalog";
import type { Product } from "@/types/database";

export async function listPublicProducts(): Promise<Product[]> {
  if (isMockDb()) return getMockStore().listPublicProducts();
  return sbListPublicProducts();
}

export async function listAddonProducts(): Promise<Product[]> {
  if (isMockDb()) return getMockStore().listAddonProducts();
  return sbListAddonProducts();
}

export async function createProduct(input: {
  name: string;
  sku?: string;
  price_cents: number;
  addon_price_cents?: number;
  currency?: string;
  is_addon_allowed?: boolean;
  category_id?: string | null;
  is_active?: boolean;
  description?: string | null;
}): Promise<Product> {
  if (isMockDb()) return getMockStore().createProduct(input);
  return sbCreateProduct(input);
}

export async function updateProduct(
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
): Promise<Product | null> {
  if (isMockDb()) return getMockStore().updateProduct(id, patch);
  return sbUpdateProduct(id, patch);
}
