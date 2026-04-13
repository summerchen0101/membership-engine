"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { subscriptionStatusLabel } from "@/lib/admin-ui-labels";
import { dateInputValueToIso, formatDateYmd, isoToDateInputValue } from "@/lib/date-display";
import type { AdminSubscriptionRow, AdminPlanRow, SubscriptionEmailStatus } from "@/types/admin";
import Link from "next/link";
import { useMemo, useState } from "react";

function EmailStatusBadge({ status }: { status: SubscriptionEmailStatus }) {
  if (status === "sent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        已發信
      </span>
    );
  }
  if (status === "not_sent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        未發信
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-500">
      —
    </span>
  );
}

type Props = { rows: AdminSubscriptionRow[]; plans: AdminPlanRow[]; initialSearch?: string };

export function SubscriptionsAdminList({ rows: initialRows, plans, initialSearch = "" }: Props) {
  const [search, setSearch] = useState(initialSearch);
  const [editing, setEditing] = useState<AdminSubscriptionRow | null>(null);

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
            <AdminTh>訂閱日</AdminTh>
            <AdminTh>本期建單日</AdminTh>
            <AdminTh>下期建單日</AdminTh>
            <AdminTh>加購品項</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>確認信</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={9} className="text-zinc-500">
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
                <AdminTd className="font-mono text-xs">{formatDateYmd(r.started_at)}</AdminTd>
                <AdminTd className="font-mono text-xs">{formatDateYmd(r.current_billing_at)}</AdminTd>
                <AdminTd className="font-mono text-xs">{formatDateYmd(r.next_billing_at)}</AdminTd>
                <AdminTd>{r.addon_summary === "—" ? "無" : "有"}</AdminTd>
                <AdminTd>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium">
                    {subscriptionStatusLabel(r.status)}
                  </span>
                </AdminTd>
                <AdminTd>
                  <EmailStatusBadge status={r.email_status} />
                </AdminTd>
                <AdminTd>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setEditing(r)} className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50">調整訂閱</button>
                    <Link href={`/admin/subscriptions/${r.id}`} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800">查看</Link>
                  </div>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>
      <AdminModal open={editing != null} title={editing ? `調整訂閱 · ${editing.user_name}` : "調整訂閱"} onClose={() => setEditing(null)}>
        {editing ? <EditSubscriptionForm row={editing} plans={plans} onDone={() => { setEditing(null); location.reload(); }} /> : null}
      </AdminModal>
    </div>
  );
}

function EditSubscriptionForm({ row, plans, onDone }: { row: AdminSubscriptionRow; plans: AdminPlanRow[]; onDone: () => void }) {
  const [planId, setPlanId] = useState(row.plan_id);
  const [status, setStatus] = useState(row.status);
  const [nextBillingAt, setNextBillingAt] = useState(isoToDateInputValue(row.current_billing_at));
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-4">
      <label className="block text-xs font-medium text-zinc-600">方案
        <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm">
          {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
        </select>
      </label>
      <label className="block text-xs font-medium text-zinc-600">狀態
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof row.status)} className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm">
          <option value="active">active</option>
          <option value="paused">paused</option>
          <option value="cancelled">cancelled</option>
        </select>
      </label>
      <label className="block text-xs font-medium text-zinc-600">本期建單日
        <input type="date" value={nextBillingAt} onChange={(e) => setNextBillingAt(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm" />
      </label>
      <button type="button" disabled={busy} onClick={async () => {
        setBusy(true);
        await fetch(`/api/admin/subscriptions/${row.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan_id: planId, status, next_billing_at: dateInputValueToIso(nextBillingAt) }) });
        setBusy(false);
        onDone();
      }} className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">儲存變更</button>
    </div>
  );
}
