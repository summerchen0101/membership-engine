"use client";

import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { formatMoney } from "@/lib/format-money";
import type { AdminShipmentRow } from "@/types/admin";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = { initialRows: AdminShipmentRow[] };

export function ShipmentsAdminTable({ initialRows }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [trackingById, setTrackingById] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialRows.map((r) => [r.id, r.tracking_number ?? ""])),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setRows(initialRows);
    setTrackingById(Object.fromEntries(initialRows.map((r) => [r.id, r.tracking_number ?? ""])));
  }, [initialRows]);

  const markShipped = async (orderId: string) => {
    setBusyId(orderId);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/shipments/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking_number: trackingById[orderId] ?? "" }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "更新失敗");
        return;
      }
      setRows((prev) => prev.filter((r) => r.id !== orderId));
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-red-600">{message}</p> : null}
      <AdminTable>
        <thead>
          <tr>
            <AdminTh>訂單</AdminTh>
            <AdminTh>會員</AdminTh>
            <AdminTh>金額</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>追蹤號碼</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <AdminTd colSpan={6} className="text-zinc-500">
                目前沒有待出貨訂單
              </AdminTd>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id}>
                <AdminTd>
                  <Link href={`/admin/orders/${r.id}`} className="font-mono text-xs text-violet-600 hover:underline">
                    {r.id.slice(0, 8)}…
                  </Link>
                </AdminTd>
                <AdminTd>{r.user_display}</AdminTd>
                <AdminTd>{formatMoney(r.total_cents, r.currency)}</AdminTd>
                <AdminTd>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                    {r.status}
                  </span>
                </AdminTd>
                <AdminTd>
                  <input
                    type="text"
                    className="w-full min-w-[140px] rounded-lg border border-zinc-200 px-2 py-1 text-sm"
                    placeholder="Tracking #"
                    value={trackingById[r.id] ?? ""}
                    onChange={(e) =>
                      setTrackingById((m) => ({ ...m, [r.id]: e.target.value }))
                    }
                    disabled={busyId === r.id}
                  />
                </AdminTd>
                <AdminTd>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void markShipped(r.id)}
                    className="whitespace-nowrap rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    標記已出貨
                  </button>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>
    </div>
  );
}
