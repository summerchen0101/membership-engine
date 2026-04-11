import { ShipmentsAdminTable } from "@/components/admin/ShipmentsAdminTable";
import { adminListPendingShipments } from "@/services/admin.service";

export default async function AdminShipmentsPage() {
  let rows: Awaited<ReturnType<typeof adminListPendingShipments>> = [];
  let error: string | null = null;
  try {
    rows = await adminListPendingShipments();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">待出貨</h1>
        <p className="mt-1 text-sm text-zinc-500">
          填寫追蹤號碼後標記已出貨（訂單狀態將改為 fulfilled）
        </p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <ShipmentsAdminTable initialRows={rows} />
      )}
    </div>
  );
}
