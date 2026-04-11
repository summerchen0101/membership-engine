import { CategoriesAdminTable } from "@/components/admin/CategoriesAdminTable";
import { listCategories } from "@/services/categories.service";

export default async function AdminCategoriesPage() {
  let categories: Awaited<ReturnType<typeof listCategories>> = [];
  let error: string | null = null;
  try {
    categories = await listCategories();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">商品分類</h1>
        <p className="mt-1 text-sm text-zinc-500">建立、排序、啟用／停用；停用時該類底下加購品不會出現在確認頁。</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <CategoriesAdminTable initialCategories={categories} />
      )}
    </div>
  );
}
