import { ProductQuickCreate } from "@/components/admin/ProductQuickCreate";
import { ProductsAdminTable } from "@/components/admin/ProductsAdminTable";
import { adminListProducts } from "@/services/admin.service";

export default async function AdminProductsPage() {
  let products: Awaited<ReturnType<typeof adminListProducts>> = [];
  let error: string | null = null;
  try {
    products = await adminListProducts();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">商品</h1>
        <p className="mt-1 text-sm text-zinc-500">
          編輯加購價（addon_price）、分類、可加購與上架；儲存使用 <code className="text-xs">PUT /api/products/:id</code>
        </p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <>
          <ProductQuickCreate />
          <ProductsAdminTable initialProducts={products} />
        </>
      )}
    </div>
  );
}
