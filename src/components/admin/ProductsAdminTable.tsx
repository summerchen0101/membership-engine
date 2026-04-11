"use client";

import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import type { Product, ProductCategory } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = { initialProducts: Product[] };

export function ProductsAdminTable({ initialProducts }: Props) {
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  useEffect(() => {
    void fetch("/api/categories")
      .then((r) => r.json())
      .then((d: { categories?: ProductCategory[] }) => setCategories(d.categories ?? []))
      .catch(() => setCategories([]));
  }, []);

  const updateLocal = (id: string, patch: Partial<Product>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const save = async (
    id: string,
    body: {
      addon_price: number;
      is_addon_allowed: boolean;
      category_id: string | null;
      is_active: boolean;
    },
  ) => {
    setSavingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/products/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addon_price: body.addon_price,
          is_addon_allowed: body.is_addon_allowed,
          category_id: body.category_id,
          is_active: body.is_active,
        }),
      });
      const data = (await res.json()) as { product?: Product; error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "儲存失敗");
        return;
      }
      if (data.product) {
        updateLocal(id, data.product);
        setMessage("已儲存");
        router.refresh();
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}
      <AdminTable>
        <thead>
          <tr>
            <AdminTh>SKU</AdminTh>
            <AdminTh>名稱</AdminTh>
            <AdminTh>分類</AdminTh>
            <AdminTh>加購價（分）</AdminTh>
            <AdminTh>可加購</AdminTh>
            <AdminTh>上架</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <ProductRow
              key={p.id}
              product={p}
              categories={categories}
              disabled={savingId === p.id}
              onSave={(body) => void save(p.id, body)}
            />
          ))}
        </tbody>
      </AdminTable>
    </div>
  );
}

function ProductRow({
  product,
  categories,
  disabled,
  onSave,
}: {
  product: Product;
  categories: ProductCategory[];
  disabled: boolean;
  onSave: (body: {
    addon_price: number;
    is_addon_allowed: boolean;
    category_id: string | null;
    is_active: boolean;
  }) => void;
}) {
  const [allowed, setAllowed] = useState(product.is_addon_allowed);
  const [active, setActive] = useState(product.active);
  const [categoryId, setCategoryId] = useState(product.category_id ?? "");
  const [addonPrice, setAddonPrice] = useState(String(product.addon_price_cents ?? product.price_cents));

  return (
    <tr>
      <AdminTd className="font-mono text-xs">{product.sku}</AdminTd>
      <AdminTd className="max-w-[200px] truncate">{product.name}</AdminTd>
      <AdminTd>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          disabled={disabled}
          className="max-w-[160px] rounded-lg border border-zinc-200 bg-white px-2 py-1 text-sm"
        >
          <option value="">未分類</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </AdminTd>
      <AdminTd>
        <input
          type="number"
          min={0}
          className="w-24 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-sm"
          value={addonPrice}
          onChange={(e) => setAddonPrice(e.target.value)}
          disabled={disabled}
        />
        <span className="ml-1 text-xs text-zinc-500">{product.currency}</span>
      </AdminTd>
      <AdminTd>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={allowed}
            onChange={(e) => setAllowed(e.target.checked)}
            disabled={disabled}
          />
        </label>
      </AdminTd>
      <AdminTd>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            disabled={disabled}
          />
        </label>
      </AdminTd>
      <AdminTd>
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onSave({
              addon_price: Math.max(0, Math.floor(Number(addonPrice) || 0)),
              is_addon_allowed: allowed,
              category_id: categoryId || null,
              is_active: active,
            })
          }
          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          儲存
        </button>
      </AdminTd>
    </tr>
  );
}
