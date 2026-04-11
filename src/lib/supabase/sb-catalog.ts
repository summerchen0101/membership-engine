import { addonUnitPriceCents } from "@/lib/product-pricing";
import {
  mapCategoryRow,
  mapProductRow,
} from "@/lib/supabase/mappers";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { nowIso } from "@/lib/time";
import type { Product, ProductCategory } from "@/types/database";

type ProductRow = Record<string, unknown> & {
  product_categories?: Record<string, unknown> | null;
};

function attachCategory(p: ProductRow): Product {
  const catRaw = p.product_categories;
  const category =
    catRaw && typeof catRaw === "object"
      ? mapCategoryRow(catRaw as Record<string, unknown>)
      : null;
  return mapProductRow(p, category);
}

export async function sbListCategoriesAdmin(): Promise<ProductCategory[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("product_categories")
    .select("*")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapCategoryRow(r as Record<string, unknown>));
}

export async function sbCreateCategory(input: {
  name: string;
  sort_order?: number;
  is_active?: boolean;
}): Promise<ProductCategory> {
  const supabase = createServiceRoleClient();
  const t = nowIso();
  const row = {
    name: input.name.trim(),
    sort_order: input.sort_order ?? 0,
    is_active: input.is_active !== false,
    created_at: t,
    updated_at: t,
  };
  const { data, error } = await supabase.from("product_categories").insert(row).select("*").single();
  if (error) throw new Error(error.message);
  return mapCategoryRow(data as Record<string, unknown>);
}

export async function sbUpdateCategory(
  id: string,
  patch: { name?: string; sort_order?: number; is_active?: boolean },
): Promise<ProductCategory | null> {
  const supabase = createServiceRoleClient();
  const t = nowIso();
  const updates: Record<string, unknown> = { updated_at: t };
  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.sort_order !== undefined) updates.sort_order = patch.sort_order;
  if (patch.is_active !== undefined) updates.is_active = patch.is_active;
  const { data, error } = await supabase
    .from("product_categories")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapCategoryRow(data as Record<string, unknown>);
}

export async function sbDeleteCategory(id: string): Promise<boolean> {
  const supabase = createServiceRoleClient();
  await supabase.from("products").update({ category_id: null, updated_at: nowIso() }).eq("category_id", id);
  const { data, error } = await supabase.from("product_categories").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}

async function sbSelectProductsWithJoin(activeOnly: boolean): Promise<Product[]> {
  const supabase = createServiceRoleClient();
  let q = supabase.from("products").select("*, product_categories (id, name, sort_order, is_active, created_at, updated_at)");
  if (activeOnly) q = q.eq("active", true);
  const { data, error } = await q.order("name");
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as ProductRow[];
  const catById = new Map<string, ProductCategory>();
  for (const p of rows) {
    const c = p.product_categories;
    if (c && typeof c === "object" && "id" in c) {
      catById.set(c.id as string, mapCategoryRow(c as Record<string, unknown>));
    }
  }
  return rows.map((p) => attachCategory(p));
}

function sortProductsCatalog(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const sa = a.category?.sort_order ?? 9999;
    const sb = b.category?.sort_order ?? 9999;
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name);
  });
}

export async function sbListPublicProducts(): Promise<Product[]> {
  const list = await sbSelectProductsWithJoin(true);
  return sortProductsCatalog(list);
}

export async function sbListAdminProducts(): Promise<Product[]> {
  const list = await sbSelectProductsWithJoin(false);
  return sortProductsCatalog(list);
}

export async function sbListAddonProducts(): Promise<Product[]> {
  const all = await sbSelectProductsWithJoin(true);
  const filtered = all.filter((p) => {
    if (!p.is_addon_allowed) return false;
    if (p.category_id && (!p.category || !p.category.is_active)) return false;
    return true;
  });
  return sortProductsCatalog(filtered);
}

export async function sbCreateProduct(input: {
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
  const supabase = createServiceRoleClient();
  const t = nowIso();
  const id = crypto.randomUUID();
  const sku = input.sku?.trim() || `SKU-${id.slice(0, 8).toUpperCase()}`;
  const price = Math.max(0, Math.floor(input.price_cents));
  const addon = input.addon_price_cents !== undefined ? Math.max(0, Math.floor(input.addon_price_cents)) : price;

  if (input.category_id) {
    const { data: c } = await supabase.from("product_categories").select("id").eq("id", input.category_id).maybeSingle();
    if (!c) throw new Error("CATEGORY_NOT_FOUND");
  }

  const row = {
    id,
    sku,
    name: input.name.trim(),
    description: input.description ?? null,
    price_cents: price,
    addon_price_cents: addon,
    currency: input.currency ?? "TWD",
    type: "addon" as const,
    is_addon_allowed: input.is_addon_allowed === true,
    category_id: input.category_id ?? null,
    active: input.is_active !== false,
    metadata: {},
    created_at: t,
    updated_at: t,
  };

  const { data, error } = await supabase.from("products").insert(row).select("*, product_categories (*)").single();
  if (error) {
    if (error.code === "23505") throw new Error("SKU_EXISTS");
    throw new Error(error.message);
  }
  return attachCategory(data as ProductRow);
}

export async function sbUpdateProduct(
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
  const supabase = createServiceRoleClient();
  if (patch.category_id !== undefined && patch.category_id !== null) {
    const { data: c } = await supabase.from("product_categories").select("id").eq("id", patch.category_id).maybeSingle();
    if (!c) throw new Error("CATEGORY_NOT_FOUND");
  }

  const t = nowIso();
  const updates: Record<string, unknown> = { updated_at: t };
  if (patch.name !== undefined) updates.name = patch.name.trim();
  if (patch.price_cents !== undefined) updates.price_cents = Math.max(0, Math.floor(patch.price_cents));
  if (patch.addon_price_cents !== undefined) updates.addon_price_cents = Math.max(0, Math.floor(patch.addon_price_cents));
  if (patch.is_addon_allowed !== undefined) updates.is_addon_allowed = patch.is_addon_allowed;
  if (patch.category_id !== undefined) updates.category_id = patch.category_id;
  const active =
    patch.active !== undefined
      ? patch.active
      : patch.is_active !== undefined
        ? patch.is_active
        : undefined;
  if (active !== undefined) updates.active = active;

  const { data, error } = await supabase
    .from("products")
    .update(updates)
    .eq("id", id)
    .select("*, product_categories (*)")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return attachCategory(data as ProductRow);
}

/** Addon eligibility for confirm / line items (same rules as mock). */
export async function sbIsAddonProductEligible(productId: string): Promise<boolean> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, active, is_addon_allowed, category_id, product_categories (is_active)")
    .eq("id", productId)
    .maybeSingle();
  if (error || !data) return false;
  const row = data as Record<string, unknown>;
  if (!row.active || !row.is_addon_allowed) return false;
  const categoryId = row.category_id as string | null | undefined;
  const pcRaw = row.product_categories;
  const c = (Array.isArray(pcRaw) ? pcRaw[0] : pcRaw) as { is_active?: boolean } | null | undefined;
  if (categoryId && (!c || c.is_active === false)) return false;
  return true;
}

export async function sbGetProductForAddon(productId: string): Promise<Product | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("products")
    .select("*, product_categories (*)")
    .eq("id", productId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return attachCategory(data as ProductRow);
}

export { addonUnitPriceCents };
