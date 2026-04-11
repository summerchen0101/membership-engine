import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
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
        <AdminTable>
          <thead>
            <tr>
              <AdminTh>會員</AdminTh>
              <AdminTh>方案</AdminTh>
              <AdminTh>狀態</AdminTh>
              <AdminTh>next_billing_at</AdminTh>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <AdminTd className="text-zinc-500" colSpan={4}>
                  尚無訂閱
                </AdminTd>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <AdminTd>
                    <span className="font-medium">{r.user_name}</span>
                    <br />
                    <span className="text-xs text-zinc-500">{r.user_email ?? "—"}</span>
                  </AdminTd>
                  <AdminTd>{r.plan_name}</AdminTd>
                  <AdminTd>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium">
                      {r.status}
                    </span>
                  </AdminTd>
                  <AdminTd className="font-mono text-xs">{r.next_billing_at}</AdminTd>
                </tr>
              ))
            )}
          </tbody>
        </AdminTable>
      )}
    </div>
  );
}
