"use client";

import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import type { SubscriptionPlan } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Props = { initialPlans: SubscriptionPlan[] };

export function PlansAdminTable({ initialPlans }: Props) {
  const router = useRouter();
  const [plans, setPlans] = useState(initialPlans);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    slug: "",
    name: "",
    price_cents: "",
    billing_interval: "month",
    packs_per_month: "",
  });

  useEffect(() => {
    setPlans(initialPlans);
  }, [initialPlans]);

  const create = async () => {
    setCreating(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/subscription-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: draft.slug.trim(),
          name: draft.name.trim(),
          price_cents: Math.max(0, Math.floor(Number(draft.price_cents) || 0)),
          billing_interval: draft.billing_interval,
          packs_per_month: draft.packs_per_month.trim() === "" ? null : Math.floor(Number(draft.packs_per_month) || 0),
          active: true,
        }),
      });
      const data = (await res.json()) as { plan?: SubscriptionPlan; error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "建立失敗");
        return;
      }
      if (data.plan) {
        setPlans((prev) => [...prev, data.plan!].sort((a, b) => a.name.localeCompare(b.name)));
        setDraft({ slug: "", name: "", price_cents: "", billing_interval: "month", packs_per_month: "" });
        setMessage("已建立");
        router.refresh();
      }
    } finally {
      setCreating(false);
    }
  };

  const save = async (id: string, body: Record<string, unknown>) => {
    setSavingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/subscription-plans/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { plan?: SubscriptionPlan; error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "儲存失敗");
        return;
      }
      if (data.plan) {
        setPlans((prev) => prev.map((plan) => (plan.id === id ? data.plan! : plan)));
        setMessage("已儲存");
        router.refresh();
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}

      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 md:grid-cols-5">
        <input
          value={draft.slug}
          onChange={(e) => setDraft((prev) => ({ ...prev, slug: e.target.value }))}
          placeholder="slug"
          className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
        />
        <input
          value={draft.name}
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
          placeholder="方案名稱"
          className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={0}
          value={draft.price_cents}
          onChange={(e) => setDraft((prev) => ({ ...prev, price_cents: e.target.value }))}
          placeholder="price_cents"
          className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
        />
        <select
          value={draft.billing_interval}
          onChange={(e) => setDraft((prev) => ({ ...prev, billing_interval: e.target.value }))}
          className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
        >
          <option value="month">month</option>
          <option value="year">year</option>
        </select>
        <div className="flex gap-2">
          <input
            type="number"
            min={0}
            value={draft.packs_per_month}
            onChange={(e) => setDraft((prev) => ({ ...prev, packs_per_month: e.target.value }))}
            placeholder="packs_per_month"
            className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={creating || !draft.slug.trim() || !draft.name.trim()}
            onClick={() => void create()}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            建立
          </button>
        </div>
      </div>

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>Slug</AdminTh>
            <AdminTh>名稱</AdminTh>
            <AdminTh>價格</AdminTh>
            <AdminTh>週期</AdminTh>
            <AdminTh>packs</AdminTh>
            <AdminTh>啟用</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {plans.map((plan) => (
            <PlanRow
              key={plan.id}
              plan={plan}
              disabled={savingId === plan.id}
              onSave={(body) => void save(plan.id, body)}
            />
          ))}
        </tbody>
      </AdminTable>
    </div>
  );
}

function PlanRow({
  plan,
  disabled,
  onSave,
}: {
  plan: SubscriptionPlan;
  disabled: boolean;
  onSave: (body: Record<string, unknown>) => void;
}) {
  const [slug, setSlug] = useState(plan.slug);
  const [name, setName] = useState(plan.name);
  const [price, setPrice] = useState(String(plan.price_cents));
  const [interval, setInterval] = useState(plan.billing_interval);
  const [packs, setPacks] = useState(
    typeof plan.metadata?.packs_per_month === "number" ? String(plan.metadata.packs_per_month) : "",
  );
  const [active, setActive] = useState(plan.active);

  return (
    <tr>
      <AdminTd>
        <input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          disabled={disabled}
          className="w-40 rounded-lg border border-zinc-200 px-2 py-1 text-sm"
        />
      </AdminTd>
      <AdminTd>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={disabled}
          className="w-48 rounded-lg border border-zinc-200 px-2 py-1 text-sm"
        />
      </AdminTd>
      <AdminTd>
        <input
          type="number"
          min={0}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          disabled={disabled}
          className="w-28 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-sm"
        />
      </AdminTd>
      <AdminTd>
        <select
          value={interval}
          onChange={(e) => setInterval(e.target.value as SubscriptionPlan["billing_interval"])}
          disabled={disabled}
          className="rounded-lg border border-zinc-200 px-2 py-1 text-sm"
        >
          <option value="month">month</option>
          <option value="year">year</option>
        </select>
      </AdminTd>
      <AdminTd>
        <input
          type="number"
          min={0}
          value={packs}
          onChange={(e) => setPacks(e.target.value)}
          disabled={disabled}
          className="w-24 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-sm"
        />
      </AdminTd>
      <AdminTd>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={disabled} />
      </AdminTd>
      <AdminTd>
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onSave({
              slug: slug.trim(),
              name: name.trim(),
              price_cents: Math.max(0, Math.floor(Number(price) || 0)),
              billing_interval: interval,
              packs_per_month: packs.trim() === "" ? null : Math.floor(Number(packs) || 0),
              active,
            })
          }
          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          儲存
        </button>
      </AdminTd>
    </tr>
  );
}
