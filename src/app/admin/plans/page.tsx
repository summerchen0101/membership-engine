import { PlansAdminTable } from "@/components/admin/PlansAdminTable";
import { listAdminSubscriptionPlans } from "@/services/plans.service";

export default async function AdminPlansPage() {
  let plans: Awaited<ReturnType<typeof listAdminSubscriptionPlans>> = [];
  let error: string | null = null;
  try {
    plans = await listAdminSubscriptionPlans();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">訂閱方案</h1>
        <p className="mt-1 text-sm text-zinc-500">建立與編輯方案，包含價格、週期、啟用狀態與 packs_per_month。</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <PlansAdminTable initialPlans={plans} />
      )}
    </div>
  );
}
