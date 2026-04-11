"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { billingIntervalLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import { centsToYuanInputValue, yuanToCents } from "@/lib/twd-money";
import type { SubscriptionPlan } from "@/types/database";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = { initialPlans: SubscriptionPlan[] };

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function PlansAdminTable({ initialPlans }: Props) {
  const router = useRouter();
  const [plans, setPlans] = useState(initialPlans);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null);

  useEffect(() => {
    setPlans(initialPlans);
  }, [initialPlans]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return plans;
    return plans.filter(
      (p) => p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q),
    );
  }, [plans, search]);

  const closeModal = () => {
    setModal(null);
    setEditing(null);
  };

  const packsFromPlan = (p: SubscriptionPlan) =>
    typeof p.metadata?.packs_per_month === "number" ? String(p.metadata.packs_per_month) : "";
  const homepageSlotFromPlan = (p: SubscriptionPlan) =>
    typeof p.metadata?.homepage_slot === "number" ? String(p.metadata.homepage_slot) : "";

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}

      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋方案名稱或網址代碼…"
        actions={
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setModal("create");
            }}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
          >
            新增方案
          </button>
        }
      />

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>網址代碼</AdminTh>
            <AdminTh>方案名稱</AdminTh>
            <AdminTh>每期金額</AdminTh>
            <AdminTh>計費週期</AdminTh>
            <AdminTh>每月配送數量（包）</AdminTh>
            <AdminTh>首頁排序</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={8} className="text-zinc-500">
                {plans.length === 0 ? "尚無方案" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((plan) => (
              <tr key={plan.id}>
                <AdminTd className="font-mono text-xs">{plan.slug}</AdminTd>
                <AdminTd className="font-medium">{plan.name}</AdminTd>
                <AdminTd>{formatMoney(plan.price_cents, plan.currency)}</AdminTd>
                <AdminTd>{billingIntervalLabel(plan.billing_interval)}</AdminTd>
                <AdminTd>{packsFromPlan(plan) || "—"}</AdminTd>
                <AdminTd>{homepageSlotFromPlan(plan) || "—"}</AdminTd>
                <AdminTd>
                  <span
                    className={
                      plan.active
                        ? "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800"
                        : "rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600"
                    }
                  >
                    {plan.active ? "上架" : "下架"}
                  </span>
                </AdminTd>
                <AdminTd>
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setEditing(plan);
                      setModal("edit");
                    }}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                  >
                    編輯
                  </button>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <AdminModal open={modal === "create"} title="新增訂閱方案" onClose={closeModal}>
        <PlanForm
          mode="create"
          onCancel={closeModal}
          onSaved={() => {
            setMessage("已建立");
            closeModal();
            router.refresh();
          }}
          onError={setMessage}
        />
      </AdminModal>

      <AdminModal open={modal === "edit" && editing != null} title="編輯訂閱方案" onClose={closeModal}>
        {editing ? (
          <PlanForm
            key={editing.id}
            mode="edit"
            plan={editing}
            onCancel={closeModal}
            onSaved={() => {
              setMessage("已儲存");
              closeModal();
              router.refresh();
            }}
            onError={setMessage}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function PlanForm({
  mode,
  plan,
  onCancel,
  onSaved,
  onError,
}: {
  mode: "create" | "edit";
  plan?: SubscriptionPlan;
  onCancel: () => void;
  onSaved: () => void;
  onError: (msg: string | null) => void;
}) {
  const [slug, setSlug] = useState(plan?.slug ?? "");
  const [name, setName] = useState(plan?.name ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [priceYuan, setPriceYuan] = useState(plan ? centsToYuanInputValue(plan.price_cents) : "");
  const [interval, setInterval] = useState<SubscriptionPlan["billing_interval"]>(
    plan?.billing_interval ?? "month",
  );
  const [packs, setPacks] = useState(
    plan && typeof plan.metadata?.packs_per_month === "number"
      ? String(plan.metadata.packs_per_month)
      : "",
  );
  const [homepageSlot, setHomepageSlot] = useState(
    plan && typeof plan.metadata?.homepage_slot === "number"
      ? String(plan.metadata.homepage_slot)
      : "",
  );
  const [originalPriceYuan, setOriginalPriceYuan] = useState(
    plan && typeof plan.metadata?.original_price_cents === "number"
      ? centsToYuanInputValue(plan.metadata.original_price_cents as number)
      : "",
  );
  const [cardEyebrow, setCardEyebrow] = useState(
    plan && typeof plan.metadata?.card_eyebrow === "string" ? plan.metadata.card_eyebrow : "",
  );
  const [monthlyCreditYuan, setMonthlyCreditYuan] = useState(
    plan && typeof plan.metadata?.monthly_credit_cents === "number"
      ? centsToYuanInputValue(plan.metadata.monthly_credit_cents as number)
      : "",
  );
  const [birthdayCreditYuan, setBirthdayCreditYuan] = useState(
    plan && typeof plan.metadata?.birthday_credit_cents === "number"
      ? centsToYuanInputValue(plan.metadata.birthday_credit_cents as number)
      : "",
  );
  const [memberDayBenefit, setMemberDayBenefit] = useState(
    plan && typeof plan.metadata?.member_day_benefit === "string" ? plan.metadata.member_day_benefit : "",
  );
  const [benefitNotes, setBenefitNotes] = useState(
    plan && typeof plan.metadata?.benefit_notes === "string" ? plan.metadata.benefit_notes : "",
  );
  const [recommended, setRecommended] = useState(plan?.metadata?.recommended === true);
  const [active, setActive] = useState(plan?.active ?? true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlug(plan?.slug ?? "");
    setName(plan?.name ?? "");
    setDescription(plan?.description ?? "");
    setPriceYuan(plan ? centsToYuanInputValue(plan.price_cents) : "");
    setInterval(plan?.billing_interval ?? "month");
    setPacks(
      plan && typeof plan.metadata?.packs_per_month === "number"
        ? String(plan.metadata.packs_per_month)
        : "",
    );
    setHomepageSlot(
      plan && typeof plan.metadata?.homepage_slot === "number"
        ? String(plan.metadata.homepage_slot)
        : "",
    );
    setOriginalPriceYuan(
      plan && typeof plan.metadata?.original_price_cents === "number"
        ? centsToYuanInputValue(plan.metadata.original_price_cents as number)
        : "",
    );
    setCardEyebrow(plan && typeof plan.metadata?.card_eyebrow === "string" ? plan.metadata.card_eyebrow : "");
    setMonthlyCreditYuan(
      plan && typeof plan.metadata?.monthly_credit_cents === "number"
        ? centsToYuanInputValue(plan.metadata.monthly_credit_cents as number)
        : "",
    );
    setBirthdayCreditYuan(
      plan && typeof plan.metadata?.birthday_credit_cents === "number"
        ? centsToYuanInputValue(plan.metadata.birthday_credit_cents as number)
        : "",
    );
    setMemberDayBenefit(
      plan && typeof plan.metadata?.member_day_benefit === "string" ? plan.metadata.member_day_benefit : "",
    );
    setBenefitNotes(
      plan && typeof plan.metadata?.benefit_notes === "string" ? plan.metadata.benefit_notes : "",
    );
    setRecommended(plan?.metadata?.recommended === true);
    setActive(plan?.active ?? true);
  }, [plan]);

  const submit = async () => {
    const s = slug.trim();
    const n = name.trim();
    if (!s || !n) {
      onError("請填寫網址代碼與方案名稱");
      return;
    }
    if (priceYuan.trim() === "") {
      onError("請填寫每期金額（元）");
      return;
    }
    const priceNum = Number.parseFloat(priceYuan.replace(/,/g, ""));
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      onError("請填寫有效的每期金額（元）");
      return;
    }
    const priceCents = yuanToCents(priceYuan);
    const packsVal = packs.trim() === "" ? null : Math.max(0, Math.floor(Number(packs) || 0));
    const homepageSlotVal =
      homepageSlot.trim() === "" ? null : Math.max(1, Math.floor(Number(homepageSlot) || 1));
    const originalPriceVal =
      originalPriceYuan.trim() === "" ? null : yuanToCents(originalPriceYuan);
    const monthlyCreditVal = monthlyCreditYuan.trim() === "" ? null : yuanToCents(monthlyCreditYuan);
    const birthdayCreditVal = birthdayCreditYuan.trim() === "" ? null : yuanToCents(birthdayCreditYuan);
    setBusy(true);
    onError(null);
    try {
      if (mode === "create") {
        const res = await fetch("/api/admin/subscription-plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: s,
            name: n,
            description: description.trim() || null,
            price_cents: priceCents,
            billing_interval: interval,
            packs_per_month: packsVal,
            homepage_slot: homepageSlotVal,
            original_price_cents: originalPriceVal,
            recommended,
            card_eyebrow: cardEyebrow.trim() || null,
            monthly_credit_cents: monthlyCreditVal,
            birthday_credit_cents: birthdayCreditVal,
            member_day_benefit: memberDayBenefit.trim() || null,
            benefit_notes: benefitNotes.trim() || null,
            active,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          onError(data.error ?? "建立失敗");
          return;
        }
        onSaved();
        return;
      }
      if (!plan) return;
      const res = await fetch(`/api/admin/subscription-plans/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: s,
          name: n,
          description: description.trim() || null,
          price_cents: priceCents,
          billing_interval: interval,
          packs_per_month: packsVal,
          homepage_slot: homepageSlotVal,
          original_price_cents: originalPriceVal,
          recommended,
          card_eyebrow: cardEyebrow.trim() || null,
          monthly_credit_cents: monthlyCreditVal,
          birthday_credit_cents: birthdayCreditVal,
          member_day_benefit: memberDayBenefit.trim() || null,
          benefit_notes: benefitNotes.trim() || null,
          active,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error ?? "儲存失敗");
        return;
      }
      onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">金額請以<strong className="text-zinc-700">新台幣／元</strong>填寫（可含小數，例如 99.5）。</p>
      <label className="block text-xs font-medium text-zinc-600">
        網址代碼（英文小寫、連字號，用於系統辨識）
        <input
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        方案顯示名稱
        <input value={name} onChange={(e) => setName(e.target.value)} disabled={busy} className={fieldClass} />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        方案說明
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={busy}
          rows={3}
          className={fieldClass}
          placeholder="例如：適合每日穩定補充、輕量入門族群"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        每期金額（新台幣／元）
        <input
          type="number"
          min={0}
          step="0.01"
          value={priceYuan}
          onChange={(e) => setPriceYuan(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        計費週期
        <select
          value={interval}
          onChange={(e) => setInterval(e.target.value as SubscriptionPlan["billing_interval"])}
          disabled={busy}
          className={fieldClass}
        >
          <option value="month">每月</option>
          <option value="year">每年</option>
        </select>
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        每月配送數量（包）（選填，用於訂閱頁說明）
        <input
          type="number"
          min={0}
          value={packs}
          onChange={(e) => setPacks(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
          placeholder="例如 2"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        首頁排序（選填，填 1/2/3 會優先出現在首頁）
        <input
          type="number"
          min={1}
          value={homepageSlot}
          onChange={(e) => setHomepageSlot(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
          placeholder="例如 1"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        卡片小標（選填，首頁方案卡第一行）
        <input
          value={cardEyebrow}
          onChange={(e) => setCardEyebrow(e.target.value)}
          disabled={busy}
          className={fieldClass}
          placeholder="例如：輕鬆隨享"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        原價（選填，新台幣／元；首頁會顯示刪除線與省下金額）
        <input
          type="number"
          min={0}
          step="0.01"
          value={originalPriceYuan}
          onChange={(e) => setOriginalPriceYuan(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
          placeholder="例如 1100"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        每月購物金（元）
        <input
          type="number"
          min={0}
          step="0.01"
          value={monthlyCreditYuan}
          onChange={(e) => setMonthlyCreditYuan(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
          placeholder="例如 100"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        生日禮金（元）
        <input
          type="number"
          min={0}
          step="0.01"
          value={birthdayCreditYuan}
          onChange={(e) => setBirthdayCreditYuan(e.target.value)}
          disabled={busy}
          className={`${fieldClass} font-mono`}
          placeholder="例如 300"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        會員日福利
        <input
          value={memberDayBenefit}
          onChange={(e) => setMemberDayBenefit(e.target.value)}
          disabled={busy}
          className={fieldClass}
          placeholder="例如：會員日全站 9 折"
        />
      </label>
      <label className="block text-xs font-medium text-zinc-600">
        其他福利備註
        <textarea
          value={benefitNotes}
          onChange={(e) => setBenefitNotes(e.target.value)}
          disabled={busy}
          rows={3}
          className={fieldClass}
          placeholder="例如：限定口味優先購、加贈隨行包"
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input
          type="checkbox"
          checked={recommended}
          onChange={(e) => setRecommended(e.target.checked)}
          disabled={busy}
        />
        標記為首頁主打方案
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={busy} />
        方案上架（訪客可見）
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
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "處理中…" : mode === "create" ? "建立" : "儲存變更"}
        </button>
      </div>
    </div>
  );
}
