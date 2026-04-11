import { OrdersAdminList } from "@/components/admin/OrdersAdminList";
import { adminListOrders } from "@/services/admin.service";

export default async function AdminOrdersPage() {
  let rows: Awaited<ReturnType<typeof adminListOrders>> = [];
  let error: string | null = null;
  try {
    rows = await adminListOrders();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">訂單列表</h1>
        <p className="mt-1 text-sm text-zinc-500">點擊訂單編號查看明細與加購</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <OrdersAdminList rows={rows} />
      )}
    </div>
  );
}
