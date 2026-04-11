"use client";

import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import type { ProductCategory } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = { initialCategories: ProductCategory[] };

export function CategoriesAdminTable({ initialCategories }: Props) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    setMessage(null);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, sort_order: 0, is_active: true }),
      });
      const data = (await res.json()) as { category?: ProductCategory; error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "建立失敗");
        return;
      }
      if (data.category) {
        setCategories((prev) => [...prev, data.category!].sort((a, b) => a.sort_order - b.sort_order));
        setNewName("");
        setMessage("已建立");
        router.refresh();
      }
    } finally {
      setCreating(false);
    }
  };

  const save = async (id: string, body: PutCategoryPayload) => {
    setSavingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/categories/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { category?: ProductCategory; error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "儲存失敗");
        return;
      }
      if (data.category) {
        setCategories((prev) =>
          prev.map((c) => (c.id === id ? data.category! : c)).sort((a, b) => a.sort_order - b.sort_order),
        );
        setMessage("已儲存");
        router.refresh();
      }
    } finally {
      setSavingId(null);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("刪除分類？商品將變成未分類。")) return;
    setDeletingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setMessage(data.error ?? "刪除失敗");
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== id));
      setMessage("已刪除");
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}

      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
        <label className="flex min-w-[200px] flex-1 flex-col text-xs font-medium text-zinc-600">
          新分類名稱
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="mt-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
            placeholder="例如：飲品加購"
          />
        </label>
        <button
          type="button"
          disabled={creating || !newName.trim()}
          onClick={() => void create()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          建立
        </button>
      </div>

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>名稱</AdminTh>
            <AdminTh>排序</AdminTh>
            <AdminTh>啟用</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <CategoryRow
              key={c.id}
              category={c}
              disabled={savingId === c.id || deletingId === c.id}
              onSave={(body) => void save(c.id, body)}
              onDelete={() => void remove(c.id)}
            />
          ))}
        </tbody>
      </AdminTable>
    </div>
  );
}

type PutCategoryPayload = { name?: string; sort_order?: number; is_active?: boolean };

function CategoryRow({
  category,
  disabled,
  onSave,
  onDelete,
}: {
  category: ProductCategory;
  disabled: boolean;
  onSave: (body: PutCategoryPayload) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [sort, setSort] = useState(String(category.sort_order));
  const [active, setActive] = useState(category.is_active);

  return (
    <tr>
      <AdminTd>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={disabled}
          className="w-full min-w-[140px] rounded-lg border border-zinc-200 px-2 py-1 text-sm"
        />
      </AdminTd>
      <AdminTd>
        <input
          type="number"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          disabled={disabled}
          className="w-20 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-sm"
        />
      </AdminTd>
      <AdminTd>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            disabled={disabled}
          />
          <span className="text-xs text-zinc-500">is_active</span>
        </label>
      </AdminTd>
      <AdminTd>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onSave({
                name: name.trim(),
                sort_order: Math.floor(Number(sort) || 0),
                is_active: active,
              })
            }
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            儲存
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onDelete}
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            刪除
          </button>
        </div>
      </AdminTd>
    </tr>
  );
}
