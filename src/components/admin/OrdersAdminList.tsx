"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import {
  fulfillmentStatusLabel,
  paymentStatusLabel,
} from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import { formatDateYmd } from "@/lib/date-display";
import type { AdminOrderRow } from "@/types/admin";
import Link from "next/link";
import { useMemo, useState } from "react";

type Props = { rows: AdminOrderRow[] };

function canRetryPayment(row: AdminOrderRow): boolean {
  return row.total_cents > 0 && row.payment_status !== "paid";
}

export function OrdersAdminList({ rows: initialRows }: Props) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return initialRows;
    return initialRows.filter(
      (r) =>
        r.user_display.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        paymentStatusLabel(r.payment_status).toLowerCase().includes(q) ||
        fulfillmentStatusLabel(r.fulfillment_status).toLowerCase().includes(q),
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
            <AdminTh>金流狀態</AdminTh>
            <AdminTh>物流狀態</AdminTh>
            <AdminTh>建立日</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={7} className="text-zinc-500">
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
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                    {paymentStatusLabel(r.payment_status)}
                  </span>
                </AdminTd>
                <AdminTd>
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                    {fulfillmentStatusLabel(r.fulfillment_status)}
                  </span>
                </AdminTd>
                <AdminTd className="font-mono text-xs text-zinc-600">{formatDateYmd(r.created_at)}</AdminTd>
                <AdminTd>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/admin/orders/${r.id}`}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      查看
                    </Link>
                    {canRetryPayment(r) ? (
                      <a
                        href={`/api/payments/ecpay/checkout?orderId=${encodeURIComponent(r.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-[#2f9e69] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27885a]"
                      >
                        付款連結
                      </a>
                    ) : null}
                  </div>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>
    </div>
  );
}
