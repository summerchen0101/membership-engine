"use client";

import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import type { AdminCreditAdjustmentRow, AdminCreditRow } from "@/types/admin";
import { formatMoney } from "@/lib/format-money";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = {
  initialCredits: AdminCreditRow[];
  initialAdjustments: AdminCreditAdjustmentRow[];
};

export function CreditsAdminTable({ initialCredits, initialAdjustments }: Props) {
  const router = useRouter();
  const [credits, setCredits] = useState(initialCredits);
  const [adjustments, setAdjustments] = useState(initialAdjustments);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setCredits(initialCredits);
  }, [initialCredits]);

  useEffect(() => {
    setAdjustments(initialAdjustments);
  }, [initialAdjustments]);

  const adjust = async (userId: string, deltaCents: number, reason: string) => {
    setSavingUserId(userId);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, delta_cents: deltaCents, reason }),
      });
      const data = (await res.json()) as {
        credit?: { user_id: string; balance_cents: number; updated_at: string };
        adjustment?: AdminCreditAdjustmentRow;
        error?: string;
      };
      if (!res.ok) {
        setMessage(data.error ?? "調整失敗");
        return;
      }
      if (data.credit) {
        setCredits((prev) =>
          prev.map((row) =>
            row.user_id === userId
              ? { ...row, balance_cents: data.credit!.balance_cents, updated_at: data.credit!.updated_at }
              : row,
          ),
        );
      }
      if (data.adjustment) {
        const current = credits.find((row) => row.user_id === userId);
        setAdjustments((prev) => [
          {
            ...data.adjustment!,
            user_display: current?.user_display ?? data.adjustment!.user_display,
            user_email: current?.user_email ?? data.adjustment!.user_email,
          },
          ...prev,
        ].slice(0, 20));
      }
      setMessage("已調整");
      router.refresh();
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>會員</AdminTh>
            <AdminTh>餘額</AdminTh>
            <AdminTh>更新時間</AdminTh>
            <AdminTh>調整</AdminTh>
          </tr>
        </thead>
        <tbody>
          {credits.map((row) => (
            <CreditRow
              key={row.user_id}
              row={row}
              disabled={savingUserId === row.user_id}
              onAdjust={(delta, reason) => void adjust(row.user_id, delta, reason)}
            />
          ))}
        </tbody>
      </AdminTable>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-zinc-900">最近異動</h2>
        <AdminTable>
          <thead>
            <tr>
              <AdminTh>會員</AdminTh>
              <AdminTh>變動</AdminTh>
              <AdminTh>原因</AdminTh>
              <AdminTh>時間</AdminTh>
            </tr>
          </thead>
          <tbody>
            {adjustments.map((row) => (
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
                <AdminTd>{row.reason ?? "—"}</AdminTd>
                <AdminTd className="font-mono text-xs">{row.created_at}</AdminTd>
              </tr>
            ))}
          </tbody>
        </AdminTable>
      </div>
    </div>
  );
}

function CreditRow({
  row,
  disabled,
  onAdjust,
}: {
  row: AdminCreditRow;
  disabled: boolean;
  onAdjust: (deltaCents: number, reason: string) => void;
}) {
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");

  return (
    <tr>
      <AdminTd>
        <span className="font-medium">{row.user_display}</span>
        <br />
        <span className="text-xs text-zinc-500">{row.user_email ?? "—"}</span>
      </AdminTd>
      <AdminTd>{formatMoney(row.balance_cents, "TWD")}</AdminTd>
      <AdminTd className="font-mono text-xs">{row.updated_at}</AdminTd>
      <AdminTd>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            placeholder="正負分值"
            disabled={disabled}
            className="w-28 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-sm"
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="原因"
            disabled={disabled}
            className="w-40 rounded-lg border border-zinc-200 px-2 py-1 text-sm"
          />
          <button
            type="button"
            disabled={disabled || Math.trunc(Number(delta) || 0) === 0}
            onClick={() => {
              onAdjust(Math.trunc(Number(delta) || 0), reason.trim());
              setDelta("");
              setReason("");
            }}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            套用
          </button>
        </div>
      </AdminTd>
    </tr>
  );
}
