import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { formatMoney } from "@/lib/format-money";
import { adminListOrders } from "@/services/admin.service";
import Link from "next/link";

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
        <AdminTable>
          <thead>
            <tr>
              <AdminTh>訂單</AdminTh>
              <AdminTh>會員</AdminTh>
              <AdminTh>金額</AdminTh>
              <AdminTh>狀態</AdminTh>
              <AdminTh>建立時間</AdminTh>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <AdminTd colSpan={5} className="text-zinc-500">
                  尚無訂單
                </AdminTd>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <AdminTd>
                    <Link
                      href={`/admin/orders/${r.id}`}
                      className="font-mono text-violet-600 hover:underline"
                    >
                      {r.id.slice(0, 8)}…
                    </Link>
                  </AdminTd>
                  <AdminTd>{r.user_display}</AdminTd>
                  <AdminTd className="font-medium">{formatMoney(r.total_cents, r.currency)}</AdminTd>
                  <AdminTd>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium">
                      {r.status}
                    </span>
                  </AdminTd>
                  <AdminTd className="font-mono text-xs text-zinc-600">{r.created_at}</AdminTd>
                </tr>
              ))
            )}
          </tbody>
        </AdminTable>
      )}
    </div>
  );
}
