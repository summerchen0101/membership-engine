"use client";

import type { ProductCategory } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function ProductQuickCreate() {
  const router = useRouter();
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [addonPrice, setAddonPrice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/categories")
      .then((r) => r.json())
      .then((d: { categories?: ProductCategory[] }) => setCategories(d.categories ?? []));
  }, []);

  const submit = async () => {
    const n = name.trim();
    const p = Math.floor(Number(price) || 0);
    if (!n || p < 0) {
      setMsg("請填名稱與 price（分）");
      return;
    }
    const ap = addonPrice.trim() === "" ? p : Math.max(0, Math.floor(Number(addonPrice) || 0));
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: n,
          price: p,
          addon_price: ap,
          category_id: categoryId || null,
          is_addon_allowed: allowed,
          is_active: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMsg(data.error ?? "建立失敗");
        return;
      }
      setName("");
      setPrice("");
      setAddonPrice("");
      setCategoryId("");
      setAllowed(false);
      setMsg("已建立");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
      <h2 className="text-sm font-semibold text-zinc-900">快速新增商品</h2>
      <p className="mt-0.5 text-xs text-zinc-500">價格單位為分（cents），與既有欄位一致。</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-xs font-medium text-zinc-600">
          名稱
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-48 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-sm"
          />
        </label>
        <label className="flex flex-col text-xs font-medium text-zinc-600">
          price（分）
          <input
            type="number"
            min={0}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-28 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-sm"
          />
        </label>
        <label className="flex flex-col text-xs font-medium text-zinc-600">
          addon_price（分，可空＝同 price）
          <input
            type="number"
            min={0}
            value={addonPrice}
            onChange={(e) => setAddonPrice(e.target.value)}
            className="mt-1 w-36 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 font-mono text-sm"
          />
        </label>
        <label className="flex flex-col text-xs font-medium text-zinc-600">
          分類
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 w-40 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-sm"
          >
            <option value="">未分類</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-600">
          <input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />
          可加購
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {busy ? "建立中…" : "POST 建立"}
        </button>
      </div>
      {msg ? <p className="mt-2 text-sm text-zinc-600">{msg}</p> : null}
    </div>
  );
}
