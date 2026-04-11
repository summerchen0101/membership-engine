"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { formatAdminCreditReason } from "@/lib/admin-credit-reasons";
import { formatDateYmd } from "@/lib/date-display";
import { formatMoney } from "@/lib/format-money";
import type { AdminCreditAdjustmentRow } from "@/types/admin";
import { useMemo, useState } from "react";

export function CreditHistoryTable({ rows }: { rows: AdminCreditAdjustmentRow[] }) {
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.user_display.toLowerCase().includes(q) ||
        (row.user_email ?? "").toLowerCase().includes(q) ||
        (row.reason ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <div className="space-y-4">
      <AdminListToolbar search={search} onSearchChange={setSearch} searchPlaceholder="搜尋會員或原因…" />
      <AdminTable>
        <thead>
          <tr>
            <AdminTh>會員</AdminTh>
            <AdminTh>變動金額</AdminTh>
            <AdminTh>原因</AdminTh>
            <AdminTh>時間</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.map((row) => (
            <tr key={row.id}>
              <AdminTd>
                <span className="font-medium">{row.user_display}</span>
                <br />
                <span className="text-xs text-zinc-500">{row.user_email ?? "—"}</span>
              </AdminTd>
              <AdminTd className={row.delta_cents >= 0 ? "text-emerald-700" : "text-red-700"}>
                {row.delta_cents >= 0 ? "+" : ""}
                {formatMoney(row.delta_cents, "TWD")}
              </AdminTd>
              <AdminTd>{formatAdminCreditReason(row.reason)}</AdminTd>
              <AdminTd className="font-mono text-xs">{formatDateYmd(row.created_at)}</AdminTd>
            </tr>
          ))}
        </tbody>
      </AdminTable>
    </div>
  );
}
