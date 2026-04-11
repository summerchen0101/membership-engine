"use client";

import { formatDateTime } from "@/lib/date-display";
import type { AdminBillingJobRun } from "@/types/admin";
import { useState } from "react";

type BillingResult = {
  subscription_id: string;
  outcome: string;
  message?: string;
  cycle_id?: string;
  order_id?: string;
  order_total_cents?: number;
};

type BillingReport = {
  as_of: string;
  dry_run: boolean;
  processed_subscription_ids: string[];
  results: BillingResult[];
};

export function TestBillingCard({
  latestRun,
  latestLiveRunToday,
}: {
  latestRun: AdminBillingJobRun | null;
  latestLiveRunToday: AdminBillingJobRun | null;
}) {
  const [busy, setBusy] = useState<"dry" | "live" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BillingReport | null>(null);

  async function run(dryRun: boolean) {
    setBusy(dryRun ? "dry" : "live");
    setError(null);
    try {
      const res = await fetch("/api/admin/billing/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });
      const data = (await res.json().catch(() => ({}))) as BillingReport & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "執行失敗");
        return;
      }
      setReport(data);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-zinc-900">最近一次執行</h2>
          {latestRun ? (
            <div className="mt-3 space-y-2 text-sm text-zinc-600">
              <p>時間 {formatDateTime(latestRun.started_at)}</p>
              <p>來源 {latestRun.source === "cron" ? "Cron" : "後台手動"}</p>
              <p>模式 {latestRun.dry_run ? "Dry Run" : "正式執行"}</p>
              <p>{latestRun.summary ?? "—"}</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">目前還沒有 billing 執行紀錄。</p>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-zinc-900">今日正式執行狀態</h2>
          {latestLiveRunToday ? (
            <div className="mt-3 space-y-2 text-sm text-zinc-600">
              <p>今天已執行</p>
              <p>時間 {formatDateTime(latestLiveRunToday.started_at)}</p>
              <p>{latestLiveRunToday.summary ?? "—"}</p>
            </div>
          ) : (
            <p className="mt-3 text-sm font-medium text-amber-700">
              今天尚未偵測到正式 billing job，可先用手動執行補跑。
            </p>
          )}
        </div>
      </div>

      <div className="max-w-3xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-900">Billing 測試</h2>
        <p className="mt-1 text-sm leading-7 text-zinc-500">
          先用 dry run 檢查今天哪些訂閱會被掃到，再決定是否真的執行建單。這個工具很適合排查「為什麼今天沒開單」。
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void run(true)}
            className="rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-700 hover:bg-violet-100 disabled:opacity-50"
          >
            {busy === "dry" ? "檢查中…" : "Dry Run 檢查"}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void run(false)}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            {busy === "live" ? "執行中…" : "立即執行建單"}
          </button>
        </div>
        {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      </div>

      {report ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-zinc-900">執行結果</h3>
              <p className="mt-1 text-sm text-zinc-500">
                執行時間 {report.as_of} · {report.dry_run ? "Dry Run" : "正式執行"}
              </p>
            </div>
            <div className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700">
              掃描 {report.processed_subscription_ids.length} 筆
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {report.results.length === 0 ? (
              <div className="rounded-xl bg-zinc-50 px-4 py-4 text-sm text-zinc-500">
                這次沒有任何符合條件的訂閱。
              </div>
            ) : (
              report.results.map((result) => (
                <div
                  key={`${result.subscription_id}-${result.outcome}`}
                  className="rounded-xl border border-zinc-100 bg-zinc-50 px-4 py-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-mono text-sm font-semibold text-zinc-900">
                      {result.subscription_id}
                    </p>
                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 shadow-sm">
                      {result.outcome}
                    </span>
                  </div>
                  {result.order_id ? (
                    <p className="mt-2 text-sm text-zinc-700">
                      訂單 {result.order_id}
                      {typeof result.order_total_cents === "number" ? ` · 金額 ${result.order_total_cents / 100}` : ""}
                    </p>
                  ) : null}
                  {result.cycle_id ? <p className="mt-1 text-xs text-zinc-500">Cycle {result.cycle_id}</p> : null}
                  {result.message ? <p className="mt-2 text-sm text-zinc-600">{result.message}</p> : null}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
