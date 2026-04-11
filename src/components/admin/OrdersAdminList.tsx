"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { formatMoney } from "@/lib/format-money";
import { orderStatusLabel } from "@/lib/admin-ui-labels";
import { formatDateYmd } from "@/lib/date-display";
import type { AdminOrderRow } from "@/types/admin";
import Link from "next/link";
import { useMemo, useState } from "react";

type Props = { rows: AdminOrderRow[] };

export function OrdersAdminList({ rows: initialRows }: Props) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return initialRows;
    return initialRows.filter(
      (r) =>
        r.user_display.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        orderStatusLabel(r.status).toLowerCase().includes(q),
    );
  }, [initialRows, search]);

  return (
    <div className="space-y-4">
      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋訂單編號、會員或狀態…"
      />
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
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={5} className="text-zinc-500">
                {initialRows.length === 0 ? "尚無訂單" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((r) => (
              <tr key={r.id}>
                <AdminTd>
                  <Link href={`/admin/orders/${r.id}`} className="font-mono text-violet-600 hover:underline">
                    {r.id.slice(0, 8)}…
                  </Link>
                </AdminTd>
                <AdminTd>{r.user_display}</AdminTd>
                <AdminTd className="font-medium">{formatMoney(r.total_cents, r.currency)}</AdminTd>
                <AdminTd>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium">
                    {orderStatusLabel(r.status)}
                  </span>
                </AdminTd>
                <AdminTd className="font-mono text-xs text-zinc-600">{formatDateYmd(r.created_at)}</AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>
    </div>
  );
}
