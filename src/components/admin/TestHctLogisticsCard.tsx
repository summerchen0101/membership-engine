"use client";

import type { AdminOrderRow } from "@/types/admin";
import { useMemo, useState } from "react";

export function TestHctLogisticsCard({ rows }: { rows: AdminOrderRow[] }) {
  const [selectedOrderId, setSelectedOrderId] = useState(rows[0]?.id ?? "");
  const [weightKg, setWeightKg] = useState("1");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => rows.find((row) => row.id === selectedOrderId) ?? null,
    [rows, selectedOrderId],
  );

  async function submit() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/logistics/hct/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: selectedOrderId,
          weight_kg: Number(weightKg) || 1,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        result?: { shipment_no?: string | null; tracking_number?: string | null };
      };
      if (!res.ok) {
        setError(data.error ?? "測試失敗");
        return;
      }
      setMessage(
        `HCT 建單成功：貨號 ${data.result?.shipment_no ?? "—"} / 追蹤 ${data.result?.tracking_number ?? "—"}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-zinc-900">HCT 測試建單</h2>
      <p className="mt-1 text-sm leading-7 text-zinc-500">
        使用已付款未出貨訂單，直接測試新竹物流 `TransData_Json` 建單。這一版只測建單，不會改寫訂單狀態。
      </p>

      <label className="mt-5 block text-xs font-medium text-zinc-600">
        選擇訂單
        <select
          value={selectedOrderId}
          onChange={(e) => setSelectedOrderId(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
        >
          {rows.map((row) => (
            <option key={row.id} value={row.id}>
              {row.id.slice(0, 8)}… / {row.user_display}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-4 block text-xs font-medium text-zinc-600">
        重量（公斤）
        <input
          value={weightKg}
          onChange={(e) => setWeightKg(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
        />
      </label>

      {selected ? (
        <p className="mt-4 text-sm text-zinc-600">
          目前測試訂單：<span className="font-mono text-xs">{selected.id}</span>
        </p>
      ) : null}

      {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <div className="mt-5">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || !selectedOrderId}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "送出中…" : "測試 HCT 建單"}
        </button>
      </div>
    </div>
  );
}
