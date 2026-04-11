"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { fulfillmentStatusLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import type { AdminShipmentRow } from "@/types/admin";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = { initialRows: AdminShipmentRow[] };

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function ShipmentsAdminTable({ initialRows }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [shipOrderId, setShipOrderId] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState("");

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.user_display.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.tracking_number ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  const shipRow = shipOrderId ? rows.find((r) => r.id === shipOrderId) ?? null : null;

  useEffect(() => {
    if (shipRow) setTrackingDraft(shipRow.tracking_number ?? "");
  }, [shipRow]);

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-red-600">{message}</p> : null}

      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋訂單編號、會員或追蹤碼…"
      />

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>訂單</AdminTh>
            <AdminTh>會員</AdminTh>
            <AdminTh>金額</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={5} className="text-zinc-500">
                {rows.length === 0 ? "目前沒有待出貨訂單" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((r) => (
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
                    {fulfillmentStatusLabel(r.fulfillment_status)}
                  </span>
                </AdminTd>
                <AdminTd>
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setShipOrderId(r.id);
                    }}
                    className="whitespace-nowrap rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    填寫出貨
                  </button>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <AdminModal
        open={shipRow != null}
        title="標記已出貨"
        onClose={() => setShipOrderId(null)}
      >
        {shipRow ? (
          <ShipmentConfirmForm
            orderId={shipRow.id}
            userLabel={shipRow.user_display}
            tracking={trackingDraft}
            onTrackingChange={setTrackingDraft}
            onCancel={() => setShipOrderId(null)}
            onSuccess={() => {
              setRows((prev) => prev.filter((x) => x.id !== shipRow.id));
              setShipOrderId(null);
              router.refresh();
            }}
            onError={setMessage}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function ShipmentConfirmForm({
  orderId,
  userLabel,
  tracking,
  onTrackingChange,
  onCancel,
  onSuccess,
  onError,
}: {
  orderId: string;
  userLabel: string;
  tracking: string;
  onTrackingChange: (v: string) => void;
  onCancel: () => void;
  onSuccess: () => void;
  onError: (msg: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    onError(null);
    try {
      const res = await fetch(`/api/admin/shipments/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking_number: tracking }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error ?? "更新失敗");
        return;
      }
      onSuccess();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        訂單 <span className="font-mono text-xs">{orderId.slice(0, 8)}…</span> · {userLabel}
      </p>
      <label className="block text-xs font-medium text-zinc-600">
        物流追蹤號碼
        <input
          value={tracking}
          onChange={(e) => onTrackingChange(e.target.value)}
          disabled={busy}
          className={fieldClass}
          placeholder="請輸入貨運單號"
        />
      </label>
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          取消
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {busy ? "處理中…" : "確認已出貨"}
        </button>
      </div>
    </div>
  );
}
