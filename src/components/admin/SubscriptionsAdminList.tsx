"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { subscriptionStatusLabel } from "@/lib/admin-ui-labels";
import type { AdminSubscriptionRow } from "@/types/admin";
import { useMemo, useState } from "react";

type Props = { rows: AdminSubscriptionRow[] };

export function SubscriptionsAdminList({ rows: initialRows }: Props) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return initialRows;
    return initialRows.filter(
      (r) =>
        r.user_name.toLowerCase().includes(q) ||
        (r.user_email ?? "").toLowerCase().includes(q) ||
        r.plan_name.toLowerCase().includes(q) ||
        subscriptionStatusLabel(r.status).includes(q),
    );
  }, [initialRows, search]);

  return (
    <div className="space-y-4">
      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋會員、方案或狀態…"
      />
      <AdminTable>
        <thead>
          <tr>
            <AdminTh>會員</AdminTh>
            <AdminTh>方案</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>下次帳務日</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={4} className="text-zinc-500">
                {initialRows.length === 0 ? "尚無訂閱" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((r) => (
              <tr key={r.id}>
                <AdminTd>
                  <span className="font-medium">{r.user_name}</span>
                  <br />
                  <span className="text-xs text-zinc-500">{r.user_email ?? "—"}</span>
                </AdminTd>
                <AdminTd>{r.plan_name}</AdminTd>
                <AdminTd>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium">
                    {subscriptionStatusLabel(r.status)}
                  </span>
                </AdminTd>
                <AdminTd className="font-mono text-xs">{r.next_billing_at}</AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>
    </div>
  );
}
