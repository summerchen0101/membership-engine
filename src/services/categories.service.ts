import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type { ProductCategory } from "@/types/database";

export function listCategories(): ProductCategory[] {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().listCategoriesForAdmin();
}

export function createCategory(input: {
  name: string;
  sort_order?: number;
  is_active?: boolean;
}): ProductCategory {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().createProductCategory(input);
}

export function updateCategory(
  id: string,
  patch: { name?: string; sort_order?: number; is_active?: boolean },
): ProductCategory | null {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().updateProductCategory(id, patch);
}

export function deleteCategory(id: string): boolean {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().deleteProductCategory(id);
}
