import { ProductsAdminTable } from "@/components/admin/ProductsAdminTable";
import { adminListProducts } from "@/services/admin.service";

export default function AdminProductsPage() {
  let products: ReturnType<typeof adminListProducts> = [];
  let error: string | null = null;
  try {
    products = adminListProducts();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">商品</h1>
        <p className="mt-1 text-sm text-zinc-500">
          編輯可加購與價格（price_cents，與幣別最小單位一致）
        </p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <ProductsAdminTable initialProducts={products} />
      )}
    </div>
  );
}
