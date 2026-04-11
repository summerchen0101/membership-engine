import { CreditHistoryTable } from "@/components/admin/CreditHistoryTable";
import { adminListRecentCreditAdjustments } from "@/services/admin.service";

export default async function AdminCreditHistoryPage() {
  let rows: Awaited<ReturnType<typeof adminListRecentCreditAdjustments>> = [];
  let error: string | null = null;
  try {
    rows = await adminListRecentCreditAdjustments();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">購物金發送紀錄</h1>
        <p className="mt-1 text-sm text-zinc-500">查看生日禮金、每月贈金與其他購物金異動紀錄。</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <CreditHistoryTable rows={rows} />
      )}
    </div>
  );
}
