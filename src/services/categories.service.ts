import {
  sbCreateCategory,
  sbDeleteCategory,
  sbListCategoriesAdmin,
  sbUpdateCategory,
} from "@/lib/supabase/sb-catalog";
import type { ProductCategory } from "@/types/database";

export async function listCategories(): Promise<ProductCategory[]> {
  return sbListCategoriesAdmin();
}

export async function createCategory(input: {
  name: string;
  sort_order?: number;
  is_active?: boolean;
}): Promise<ProductCategory> {
  return sbCreateCategory(input);
}

export async function updateCategory(
  id: string,
  patch: { name?: string; sort_order?: number; is_active?: boolean },
): Promise<ProductCategory | null> {
  return sbUpdateCategory(id, patch);
}

export async function deleteCategory(id: string): Promise<boolean> {
  return sbDeleteCategory(id);
}
