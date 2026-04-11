"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import type { ProductCategory } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = { initialCategories: ProductCategory[] };

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function CategoriesAdminTable({ initialCategories }: Props) {
  const router = useRouter();
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<ProductCategory | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, search]);

  const closeModal = () => {
    setModal(null);
    setEditing(null);
  };

  const remove = async (id: string) => {
    if (!confirm("確定刪除此分類？底下商品將改為未分類。")) return;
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

      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋分類名稱…"
        actions={
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setModal("create");
            }}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            新增分類
          </button>
        }
      />

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>分類名稱</AdminTh>
            <AdminTh>排序</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={4} className="text-zinc-500">
                {categories.length === 0 ? "尚無分類" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((c) => (
              <tr key={c.id}>
                <AdminTd className="font-medium">{c.name}</AdminTd>
                <AdminTd className="font-mono text-sm">{c.sort_order}</AdminTd>
                <AdminTd>
                  <span
                    className={
                      c.is_active
                        ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800"
                        : "rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600"
                    }
                  >
                    {c.is_active ? "啟用" : "停用"}
                  </span>
                </AdminTd>
                <AdminTd>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={deletingId === c.id}
                      onClick={() => {
                        setMessage(null);
                        setEditing(c);
                        setModal("edit");
                      }}
                      className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                    >
                      編輯
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === c.id}
                      onClick={() => void remove(c.id)}
                      className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      刪除
                    </button>
                  </div>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <AdminModal open={modal === "create"} title="新增分類" onClose={closeModal}>
        <CategoryForm
          mode="create"
          onCancel={closeModal}
          onSubmit={async (body) => {
            const res = await fetch("/api/categories", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...body, is_active: body.is_active !== false }),
            });
            const data = (await res.json()) as { category?: ProductCategory; error?: string };
            if (!res.ok) {
              setMessage(data.error ?? "建立失敗");
              return;
            }
            if (data.category) {
              setCategories((prev) =>
                [...prev, data.category!].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
              );
              setMessage("已建立");
              closeModal();
              router.refresh();
            }
          }}
        />
      </AdminModal>

      <AdminModal open={modal === "edit" && editing != null} title="編輯分類" onClose={closeModal}>
        {editing ? (
          <CategoryForm
            key={editing.id}
            mode="edit"
            initial={editing}
            onCancel={closeModal}
            onSubmit={async (body) => {
              const res = await fetch(`/api/categories/${editing.id}`, {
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
                  prev
                    .map((c) => (c.id === editing.id ? data.category! : c))
                    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
                );
                setMessage("已儲存");
                closeModal();
                router.refresh();
              }
            }}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function CategoryForm({
  mode,
  initial,
  onCancel,
  onSubmit,
}: {
  mode: "create" | "edit";
  initial?: ProductCategory;
  onCancel: () => void;
  onSubmit: (body: { name: string; sort_order: number; is_active: boolean }) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [sort, setSort] = useState(String(initial?.sort_order ?? 0));
  const [active, setActive] = useState(initial?.is_active ?? true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(initial?.name ?? "");
    setSort(String(initial?.sort_order ?? 0));
    setActive(initial?.is_active ?? true);
  }, [initial]);

  const submit = async () => {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try {
      await onSubmit({
        name: n,
        sort_order: Math.floor(Number(sort) || 0),
        is_active: active,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <label className="block text-xs font-medium text-zinc-600">
        分類名稱
        <input value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        排序數字（越小越靠前）
        <input
          type="number"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        啟用此分類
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
          disabled={busy || !name.trim()}
          onClick={() => void submit()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "處理中…" : mode === "create" ? "建立" : "儲存變更"}
        </button>
      </div>
    </div>
  );
}
