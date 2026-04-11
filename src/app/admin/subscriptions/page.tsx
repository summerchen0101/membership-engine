import { SubscriptionsAdminList } from "@/components/admin/SubscriptionsAdminList";
import { adminListSubscriptions } from "@/services/admin.service";

export default async function AdminSubscriptionsPage() {
  let rows: Awaited<ReturnType<typeof adminListSubscriptions>> = [];
  let error: string | null = null;
  try {
    rows = await adminListSubscriptions();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">訂閱列表</h1>
        <p className="mt-1 text-sm text-zinc-500">所有訂閱與下次帳務日</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <SubscriptionsAdminList rows={rows} />
      )}
    </div>
  );
}
