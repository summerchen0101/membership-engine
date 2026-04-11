import { TestPaymentCard } from "@/components/admin/TestPaymentCard";
import { adminListOrders } from "@/services/admin.service";

export default async function AdminTestPaymentPage() {
  let rows: Awaited<ReturnType<typeof adminListOrders>> = [];
  let error: string | null = null;

  try {
    rows = (await adminListOrders()).filter((row) => row.status === "draft");
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">測試金流</h1>
        <p className="mt-1 text-sm text-zinc-500">使用未付款訂單直接測試綠界付款流程。</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <TestPaymentCard rows={rows} />
      )}
    </div>
  );
}
