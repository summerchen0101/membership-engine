"use client";

import { EcpayCheckoutPopupButton } from "@/components/EcpayCheckoutPopupButton";
import { formatDateYmd } from "@/lib/date-display";
import { formatMoney } from "@/lib/format-money";
import type { AdminOrderRow } from "@/types/admin";
import { useMemo, useState } from "react";

export function TestPaymentCard({ rows }: { rows: AdminOrderRow[] }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) => row.id.toLowerCase().includes(q) || row.user_display.toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <div className="space-y-6">
      <div className="max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-900">測試金流</h2>
        <p className="mt-1 text-sm leading-7 text-zinc-500">
          這裡會列出目前尚未付款的訂單。點擊後會以<strong className="font-semibold text-zinc-700">彈出視窗</strong>
          開啟綠界測試金流，不需要重走完整下單流程。
        </p>
        <label className="mt-5 block text-xs font-medium text-zinc-600">
          搜尋訂單或會員
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="輸入訂單編號或會員姓名"
            className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
          />
        </label>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500 shadow-sm">
            目前沒有可測試的未付款訂單。
          </div>
        ) : (
          filtered.map((row) => (
            <div
              key={row.id}
              className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <p className="font-mono text-sm font-semibold text-zinc-900">{row.id.slice(0, 8).toUpperCase()}</p>
                <p className="text-sm text-zinc-700">{row.user_display}</p>
                <p className="text-xs text-zinc-500">
                  建立日 {formatDateYmd(row.created_at)} · 金額 {formatMoney(row.total_cents, row.currency)}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <EcpayCheckoutPopupButton
                  orderId={row.id}
                  className="inline-flex items-center justify-center rounded-full bg-[#2f9e69] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_24px_rgba(47,158,105,0.22)] transition hover:bg-[#27885a]"
                >
                  前往綠界測試付款
                </EcpayCheckoutPopupButton>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
