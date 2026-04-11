import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import {
  sbCreateCategory,
  sbDeleteCategory,
  sbListCategoriesAdmin,
  sbUpdateCategory,
} from "@/lib/supabase/sb-catalog";
import type { ProductCategory } from "@/types/database";

export async function listCategories(): Promise<ProductCategory[]> {
  if (isMockDb()) return getMockStore().listCategoriesForAdmin();
  return sbListCategoriesAdmin();
}

export async function createCategory(input: {
  name: string;
  sort_order?: number;
  is_active?: boolean;
}): Promise<ProductCategory> {
  if (isMockDb()) return getMockStore().createProductCategory(input);
  return sbCreateCategory(input);
}

export async function updateCategory(
  id: string,
  patch: { name?: string; sort_order?: number; is_active?: boolean },
): Promise<ProductCategory | null> {
  if (isMockDb()) return getMockStore().updateProductCategory(id, patch);
  return sbUpdateCategory(id, patch);
}

export async function deleteCategory(id: string): Promise<boolean> {
  if (isMockDb()) return getMockStore().deleteProductCategory(id);
  return sbDeleteCategory(id);
}
