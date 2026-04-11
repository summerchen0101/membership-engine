"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import {
  ADMIN_CREDIT_REASON_OPTIONS,
  type AdminCreditReasonCode,
} from "@/lib/admin-credit-reasons";
import { formatMoney } from "@/lib/format-money";
import { yuanToCents } from "@/lib/twd-money";
import type { AdminMemberRow } from "@/types/admin";
import Link from "next/link";
import { useMemo, useState } from "react";

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function MembersAdminTable({
  rows,
  initialSearch = "",
}: {
  rows: AdminMemberRow[];
  initialSearch?: string;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [editMember, setEditMember] = useState<AdminMemberRow | null>(null);
  const [creditMember, setCreditMember] = useState<AdminMemberRow | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.display_name.toLowerCase().includes(q) ||
        (row.email ?? "").toLowerCase().includes(q) ||
        (row.phone ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}
      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋會員姓名、Email、電話…"
      />
      <AdminTable>
        <thead>
          <tr>
            <AdminTh>會員</AdminTh>
            <AdminTh>聯絡方式</AdminTh>
            <AdminTh>購物金</AdminTh>
            <AdminTh>訂閱</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.map((row) => (
            <tr key={row.id}>
              <AdminTd>
                <span className="font-medium">{row.display_name}</span>
                <br />
                <span className="text-xs text-zinc-500">
                  {row.email ?? "—"}
                </span>
              </AdminTd>
              <AdminTd>
                <span>{row.phone ?? "—"}</span>
                <br />
                <span className="text-xs text-zinc-500">
                  {row.address ?? "—"}
                </span>
              </AdminTd>
              <AdminTd>{formatMoney(row.credit_balance_cents, "TWD")}</AdminTd>
              <AdminTd>
                啟用中 {row.active_subscription_count} / 全部{" "}
                {row.subscription_count}
              </AdminTd>
              <AdminTd>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEditMember(row)}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
                    修改資料
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreditMember(row)}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
                    發送購物金
                  </button>
                  <Link
                    href={`/admin/subscriptions?q=${encodeURIComponent(row.email ?? row.display_name)}`}
                    className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800">
                    查看訂閱
                  </Link>
                </div>
              </AdminTd>
            </tr>
          ))}
        </tbody>
      </AdminTable>

      <AdminModal
        open={editMember != null}
        title={
          editMember ? `修改會員 · ${editMember.display_name}` : "修改會員"
        }
        onClose={() => setEditMember(null)}>
        {editMember ? (
          <EditMemberForm
            row={editMember}
            onDone={() => {
              setMessage("已更新會員資料");
              setEditMember(null);
              location.reload();
            }}
            onError={setMessage}
          />
        ) : null}
      </AdminModal>
      <AdminModal
        open={creditMember != null}
        title={
          creditMember
            ? `發送購物金 · ${creditMember.display_name}`
            : "發送購物金"
        }
        onClose={() => setCreditMember(null)}>
        {creditMember ? (
          <GrantCreditForm
            row={creditMember}
            onDone={() => {
              setMessage("已發送購物金");
              setCreditMember(null);
              location.reload();
            }}
            onError={setMessage}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function EditMemberForm({
  row,
  onDone,
  onError,
}: {
  row: AdminMemberRow;
  onDone: () => void;
  onError: (msg: string | null) => void;
}) {
  const [displayName, setDisplayName] = useState(row.display_name);
  const [email, setEmail] = useState(row.email ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [address, setAddress] = useState(row.address ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4">
      <label className="block text-xs font-medium text-zinc-600">
        姓名
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        Email
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        電話
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        地址
        <textarea
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className={fieldClass}
          rows={3}
        />
      </label>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          onError(null);
          try {
            const res = await fetch(`/api/admin/members/${row.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                display_name: displayName,
                email,
                phone,
                address,
              }),
            });
            const data = (await res.json().catch(() => ({}))) as {
              error?: string;
            };
            if (!res.ok) {
              onError(data.error ?? "更新會員資料失敗");
              return;
            }
            onDone();
          } finally {
            setBusy(false);
          }
        }}
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        儲存
      </button>
    </div>
  );
}

function GrantCreditForm({
  row,
  onDone,
  onError,
}: {
  row: AdminMemberRow;
  onDone: () => void;
  onError: (msg: string | null) => void;
}) {
  const [type, setType] = useState<AdminCreditReasonCode>("birth");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const amountNumber = Number.parseFloat(amount.replace(/,/g, "").trim());
  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        目前餘額：
        <span className="font-semibold text-zinc-900">
          {formatMoney(row.credit_balance_cents, "TWD")}
        </span>
      </p>
      <label className="block text-xs font-medium text-zinc-600">
        發送類型
        <select
          value={type}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "birth" || v === "monthly" || v === "other") setType(v);
          }}
          className={fieldClass}>
          {ADMIN_CREDIT_REASON_OPTIONS.map((option) => (
            <option key={option.code} value={option.code}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        金額（元）
        <input
          type="number"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        備註
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={fieldClass}
        />
      </label>
      <button
        type="button"
        disabled={busy || !Number.isFinite(amountNumber) || amountNumber <= 0}
        onClick={async () => {
          setBusy(true);
          onError(null);
          try {
            const res = await fetch("/api/admin/credits", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                user_id: row.id,
                delta_cents: yuanToCents(amount),
                reason: `${type}:${note.trim() || "—"}`,
              }),
            });
            const data = (await res.json().catch(() => ({}))) as {
              error?: string;
              message?: string;
              detail?: string;
            };
            if (!res.ok) {
              const hint = [data.message, data.detail].filter(Boolean).join(" ");
              onError(hint || data.error || "發送購物金失敗");
              return;
            }
            onDone();
          } finally {
            setBusy(false);
          }
        }}
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        確認發送
      </button>
    </div>
  );
}
