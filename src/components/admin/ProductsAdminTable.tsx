"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { formatMoney } from "@/lib/format-money";
import { centsToYuanInputValue } from "@/lib/twd-money";
import type { Product, ProductCategory } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = { initialProducts: Product[] };

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function ProductsAdminTable({ initialProducts }: Props) {
  const router = useRouter();
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  useEffect(() => {
    void fetch("/api/categories")
      .then((r) => r.json())
      .then((d: { categories?: ProductCategory[] }) => setCategories(d.categories ?? []))
      .catch(() => setCategories([]));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.category?.name ?? "").toLowerCase().includes(q),
    );
  }, [products, search]);

  const categoryName = (p: Product) => p.category?.name ?? "未分類";

  const closeModal = () => {
    setModal(null);
    setEditProduct(null);
  };

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}

      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋商品名稱、貨號或分類…"
        actions={
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setModal("create");
            }}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            新增商品
          </button>
        }
      />

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>貨號</AdminTh>
            <AdminTh>名稱</AdminTh>
            <AdminTh>分類</AdminTh>
            <AdminTh>加購價</AdminTh>
            <AdminTh>可加購</AdminTh>
            <AdminTh>上架</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={7} className="text-zinc-500">
                {products.length === 0 ? "尚無商品" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((p) => (
              <tr key={p.id}>
                <AdminTd className="font-mono text-xs">{p.sku}</AdminTd>
                <AdminTd className="max-w-[200px] truncate font-medium">{p.name}</AdminTd>
                <AdminTd>{categoryName(p)}</AdminTd>
                <AdminTd>{formatMoney(p.addon_price_cents ?? p.price_cents, p.currency)}</AdminTd>
                <AdminTd>{p.is_addon_allowed ? "是" : "否"}</AdminTd>
                <AdminTd>{p.active ? "是" : "否"}</AdminTd>
                <AdminTd>
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setEditProduct(p);
                      setModal("edit");
                    }}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                  >
                    編輯
                  </button>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <AdminModal
        open={modal === "create"}
        title="新增商品"
        onClose={closeModal}
      >
        <ProductCreateForm
          categories={categories}
          onCancel={closeModal}
          onCreated={() => {
            setMessage("已建立");
            closeModal();
            router.refresh();
          }}
          onError={(msg) => setMessage(msg)}
        />
      </AdminModal>

      <AdminModal open={modal === "edit" && editProduct != null} title="編輯商品" onClose={closeModal}>
        {editProduct ? (
          <ProductEditForm
            key={editProduct.id}
            product={editProduct}
            categories={categories}
            onCancel={closeModal}
            onSaved={(updated) => {
              setProducts((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
              setMessage("已儲存");
              closeModal();
              router.refresh();
            }}
            onError={(msg) => setMessage(msg)}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function ProductCreateForm({
  categories,
  onCancel,
  onCreated,
  onError,
}: {
  categories: ProductCategory[];
  onCancel: () => void;
  onCreated: () => void;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [addonPrice, setAddonPrice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const n = name.trim();
    if (!n) {
      onError("請填寫商品名稱");
      return;
    }
    if (price.trim() === "") {
      onError("請填寫標準售價（元）");
      return;
    }
    const baseYuan = Number.parseFloat(price.replace(/,/g, ""));
    if (!Number.isFinite(baseYuan) || baseYuan < 0) {
      onError("請填寫有效的標準售價（元）");
      return;
    }
    const addonYuan =
      addonPrice.trim() === ""
        ? baseYuan
        : Math.max(0, Number.parseFloat(addonPrice.replace(/,/g, "")) || 0);
    setBusy(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: n,
          price: baseYuan,
          addon_price: addonYuan,
          currency: "TWD",
          category_id: categoryId || null,
          is_addon_allowed: allowed,
          is_active: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error ?? "建立失敗");
        return;
      }
      onCreated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <label className="block text-xs font-medium text-zinc-600">
        商品名稱
        <input value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        標準售價（新台幣／元）
        <input
          type="number"
          min={0}
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        加購價（元；留空則與標準售價相同）
        <input
          type="number"
          min={0}
          step="0.01"
          value={addonPrice}
          onChange={(e) => setAddonPrice(e.target.value)}
          className={`${fieldClass} font-mono`}
          placeholder="可不填"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        商品分類
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldClass}>
          <option value="">未分類</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />
        允許作為訂閱加購品
      </label>
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          取消
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "建立中…" : "建立"}
        </button>
      </div>
    </div>
  );
}

function ProductEditForm({
  product,
  categories,
  onCancel,
  onSaved,
  onError,
}: {
  product: Product;
  categories: ProductCategory[];
  onCancel: () => void;
  onSaved: (p: Product) => void;
  onError: (msg: string) => void;
}) {
  const [addonPrice, setAddonPrice] = useState(
    centsToYuanInputValue(product.addon_price_cents ?? product.price_cents),
  );
  const [categoryId, setCategoryId] = useState(product.category_id ?? "");
  const [allowed, setAllowed] = useState(product.is_addon_allowed);
  const [active, setActive] = useState(product.active);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setAddonPrice(centsToYuanInputValue(product.addon_price_cents ?? product.price_cents));
    setCategoryId(product.category_id ?? "");
    setAllowed(product.is_addon_allowed);
    setActive(product.active);
  }, [product]);

  const submit = async () => {
    const addonYuan = Number.parseFloat(String(addonPrice).replace(/,/g, ""));
    if (!Number.isFinite(addonYuan) || addonYuan < 0) {
      onError("請填寫有效的加購價（元）");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addon_price: addonYuan,
          is_addon_allowed: allowed,
          category_id: categoryId || null,
          is_active: active,
        }),
      });
      const data = (await res.json()) as { product?: Product; error?: string };
      if (!res.ok) {
        onError(data.error ?? "儲存失敗");
        return;
      }
      if (data.product) onSaved(data.product);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        <span className="font-medium text-zinc-800">{product.name}</span>
        <span className="ml-2 font-mono text-xs text-zinc-500">{product.sku}</span>
      </p>
      <label className="block text-xs font-medium text-zinc-600">
        加購價（新台幣／元）
        <input
          type="number"
          min={0}
          step="0.01"
          value={addonPrice}
          onChange={(e) => setAddonPrice(e.target.value)}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        商品分類
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldClass}>
          <option value="">未分類</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />
        允許作為訂閱加購品
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        上架販售
      </label>
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          取消
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "儲存中…" : "儲存變更"}
        </button>
      </div>
    </div>
  );
}
