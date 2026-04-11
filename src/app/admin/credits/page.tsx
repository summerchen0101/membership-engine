import { CreditsAdminTable } from "@/components/admin/CreditsAdminTable";
import {
  adminListCredits,
  adminListRecentCreditAdjustments,
} from "@/services/admin.service";

export default async function AdminCreditsPage() {
  let credits: Awaited<ReturnType<typeof adminListCredits>> = [];
  let adjustments: Awaited<ReturnType<typeof adminListRecentCreditAdjustments>> = [];
  let error: string | null = null;
  try {
    [credits, adjustments] = await Promise.all([
      adminListCredits(),
      adminListRecentCreditAdjustments(),
    ]);
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">購物金</h1>
        <p className="mt-1 text-sm text-zinc-500">調整會員餘額，並保留最近的異動紀錄。</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <CreditsAdminTable initialCredits={credits} initialAdjustments={adjustments} />
      )}
    </div>
  );
}
