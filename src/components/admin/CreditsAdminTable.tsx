"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import {
  ADMIN_CREDIT_REASON_OPTIONS,
  formatAdminCreditReason,
  type AdminCreditReasonCode,
} from "@/lib/admin-credit-reasons";
import { formatDateYmd } from "@/lib/date-display";
import { formatMoney } from "@/lib/format-money";
import { yuanToCents } from "@/lib/twd-money";
import type { AdminCreditAdjustmentRow, AdminCreditRow } from "@/types/admin";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = {
  initialCredits: AdminCreditRow[];
  initialAdjustments: AdminCreditAdjustmentRow[];
};

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function CreditsAdminTable({
  initialCredits,
  initialAdjustments,
}: Props) {
  const router = useRouter();
  const [credits, setCredits] = useState(initialCredits);
  const [adjustments, setAdjustments] = useState(initialAdjustments);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [adjustUserId, setAdjustUserId] = useState<string | null>(null);

  useEffect(() => {
    setCredits(initialCredits);
  }, [initialCredits]);

  useEffect(() => {
    setAdjustments(initialAdjustments);
  }, [initialAdjustments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return credits;
    return credits.filter(
      (row) =>
        row.user_display.toLowerCase().includes(q) ||
        (row.user_email ?? "").toLowerCase().includes(q),
    );
  }, [credits, search]);

  const adjustTarget = adjustUserId
    ? (credits.find((r) => r.user_id === adjustUserId) ?? null)
    : null;

  return (
    <div className="space-y-6">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}

      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋會員姓名或電子郵件…"
      />

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>會員</AdminTh>
            <AdminTh>目前餘額</AdminTh>
            <AdminTh>最後更新</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={4} className="text-zinc-500">
                {credits.length === 0 ? "尚無購物金資料" : "沒有符合搜尋的會員"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((row) => (
              <tr key={row.user_id}>
                <AdminTd>
                  <span className="font-medium">{row.user_display}</span>
                  <br />
                  <span className="text-xs text-zinc-500">
                    {row.user_email ?? "—"}
                  </span>
                </AdminTd>
                <AdminTd>{formatMoney(row.balance_cents, "TWD")}</AdminTd>
                <AdminTd className="font-mono text-xs text-zinc-600">
                  {formatDateYmd(row.updated_at)}
                </AdminTd>
                <AdminTd>
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setAdjustUserId(row.user_id);
                    }}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
                    調整餘額
                  </button>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-zinc-900">最近異動紀錄</h2>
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
            {adjustments.map((row) => (
              <tr key={row.id}>
                <AdminTd>
                  <span className="font-medium">{row.user_display}</span>
                  <br />
                  <span className="text-xs text-zinc-500">
                    {row.user_email ?? "—"}
                  </span>
                </AdminTd>
                <AdminTd
                  className={
                    row.delta_cents >= 0 ? "text-emerald-700" : "text-red-700"
                  }>
                  {row.delta_cents >= 0 ? "+" : ""}
                  {formatMoney(row.delta_cents, "TWD")}
                </AdminTd>
                <AdminTd>{formatAdminCreditReason(row.reason)}</AdminTd>
                <AdminTd className="font-mono text-xs">
                  {formatDateYmd(row.created_at)}
                </AdminTd>
              </tr>
            ))}
          </tbody>
        </AdminTable>
      </div>

      <AdminModal
        open={adjustTarget != null}
        title={
          adjustTarget
            ? `調整購物金 · ${adjustTarget.user_display}`
            : "調整購物金"
        }
        onClose={() => setAdjustUserId(null)}>
        {adjustTarget ? (
          <CreditAdjustForm
            row={adjustTarget}
            onCancel={() => setAdjustUserId(null)}
            onDone={(credit, adjustment) => {
              if (credit) {
                setCredits((prev) =>
                  prev.map((r) =>
                    r.user_id === credit.user_id
                      ? {
                          ...r,
                          balance_cents: credit.balance_cents,
                          updated_at: credit.updated_at,
                        }
                      : r,
                  ),
                );
              }
              if (adjustment) {
                setAdjustments((prev) =>
                  [
                    {
                      ...adjustment,
                      user_display: adjustTarget.user_display,
                      user_email: adjustTarget.user_email,
                    },
                    ...prev,
                  ].slice(0, 20),
                );
              }
              setMessage("已調整");
              setAdjustUserId(null);
              router.refresh();
            }}
            onError={setMessage}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function CreditAdjustForm({
  row,
  onCancel,
  onDone,
  onError,
}: {
  row: AdminCreditRow;
  onCancel: () => void;
  onDone: (
    credit: {
      user_id: string;
      balance_cents: number;
      updated_at: string;
    } | null,
    adjustment: AdminCreditAdjustmentRow | null,
  ) => void;
  onError: (msg: string | null) => void;
}) {
  const [delta, setDelta] = useState("");
  const [reasonCode, setReasonCode] = useState<AdminCreditReasonCode>("other");
  const [reasonNote, setReasonNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const yuan = Number.parseFloat(delta.replace(/,/g, "").trim());
    if (!Number.isFinite(yuan) || yuan === 0) return;
    setBusy(true);
    onError(null);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: row.user_id,
          delta_cents: yuanToCents(yuan),
          reason: `${reasonCode}:${reasonNote.trim() || "—"}`,
        }),
      });
      const data = (await res.json()) as {
        credit?: { user_id: string; balance_cents: number; updated_at: string };
        adjustment?: AdminCreditAdjustmentRow;
        error?: string;
        message?: string;
        detail?: string;
      };
      if (!res.ok) {
        const hint = [data.message, data.detail].filter(Boolean).join(" ");
        onError(hint || data.error || "調整失敗");
        return;
      }
      onDone(data.credit ?? null, data.adjustment ?? null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        目前餘額：
        <span className="font-semibold text-zinc-900">
          {formatMoney(row.balance_cents, "TWD")}
        </span>
      </p>
      <label className="block text-xs font-medium text-zinc-600">
        調整金額（新台幣／元；正數為增加，負數為減少）
        <input
          type="number"
          step="0.01"
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        發送類型
        <select
          value={reasonCode}
          onChange={(e) =>
            setReasonCode(e.target.value as AdminCreditReasonCode)
          }
          disabled={busy}
          className={fieldClass}>
          {ADMIN_CREDIT_REASON_OPTIONS.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        備註
        <input
          value={reasonNote}
          onChange={(e) => setReasonNote(e.target.value)}
          disabled={busy}
          className={fieldClass}
          placeholder="例如：活動贈點、客服補發"
        />
      </label>
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
          取消
        </button>
        <button
          type="button"
          disabled={
            busy || Number.parseFloat(delta.replace(/,/g, "") || "0") === 0
          }
          onClick={() => void submit()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50">
          {busy ? "處理中…" : "確認調整"}
        </button>
      </div>
    </div>
  );
}
