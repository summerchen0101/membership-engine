"use client";

import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import type { Product } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = { initialProducts: Product[] };

export function ProductsAdminTable({ initialProducts }: Props) {
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  const updateLocal = (id: string, patch: Partial<Product>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const save = async (id: string, body: { is_addon_allowed?: boolean; price_cents?: number }) => {
    setSavingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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
            <AdminTh>可加購</AdminTh>
            <AdminTh>價格（分）</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <ProductRow
              key={p.id}
              product={p}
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
  disabled,
  onSave,
}: {
  product: Product;
  disabled: boolean;
  onSave: (body: { is_addon_allowed?: boolean; price_cents?: number }) => void;
}) {
  const [allowed, setAllowed] = useState(product.is_addon_allowed);
  const [priceCents, setPriceCents] = useState(String(product.price_cents));

  return (
    <tr>
      <AdminTd className="font-mono text-xs">{product.sku}</AdminTd>
      <AdminTd>{product.name}</AdminTd>
      <AdminTd>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={allowed}
            onChange={(e) => setAllowed(e.target.checked)}
            disabled={disabled}
          />
          <span className="text-xs text-zinc-600">is_addon_allowed</span>
        </label>
      </AdminTd>
      <AdminTd>
        <input
          type="number"
          min={0}
          className="w-28 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-sm"
          value={priceCents}
          onChange={(e) => setPriceCents(e.target.value)}
          disabled={disabled}
        />
        <span className="ml-2 text-xs text-zinc-500">{product.currency}</span>
      </AdminTd>
      <AdminTd>
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onSave({
              is_addon_allowed: allowed,
              price_cents: Math.max(0, Math.floor(Number(priceCents) || 0)),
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
