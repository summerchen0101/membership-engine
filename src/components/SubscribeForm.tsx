"use client";

import { validateCheckoutFields, type CheckoutFieldErrors } from "@/lib/checkout-validation";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

export type SubscribeFormProps = {
  selectedPlanId: string | null;
  selectedPlanName?: string | null;
};

export function SubscribeForm({ selectedPlanId, selectedPlanName }: SubscribeFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [errors, setErrors] = useState<CheckoutFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runValidate = useCallback(() => {
    const next = validateCheckoutFields({
      plan_id: selectedPlanId ?? "",
      name,
      phone,
      email,
      address,
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [selectedPlanId, name, phone, email, address]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!runValidate()) return;

    setLoading(true);
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_id: selectedPlanId,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { subscription_id?: string; error?: string };
      if (!res.ok) {
        setSubmitError(data.error ?? "建立訂閱失敗");
        return;
      }
      if (!data.subscription_id) {
        setSubmitError("回應格式錯誤");
        return;
      }
      router.push(`/subscription/confirm?subscriptionId=${encodeURIComponent(data.subscription_id)}`);
    } catch {
      setSubmitError("網路錯誤，請稍後再試");
    } finally {
      setLoading(false);
    }
  };

  const fieldClass =
    "mt-1 w-full rounded-2xl border border-[#e2dacf] bg-white px-4 py-3 text-zinc-900 outline-none ring-[#6351dc] focus:ring-2";

  return (
    <form onSubmit={(ev) => void handleSubmit(ev)} className="space-y-5">
      <div className="rounded-[24px] border border-[#e8e0d5] bg-[#faf7f2] px-4 py-4">
        <p className="text-xs font-semibold tracking-[0.18em] text-zinc-400">SELECTED PLAN</p>
        <p className="mt-2 text-lg font-bold text-zinc-900">{selectedPlanName ?? "請先選擇方案"}</p>
      </div>
      <div>
        <label className="text-sm font-medium text-zinc-700" htmlFor="sub-name">
          姓名
        </label>
        <input
          id="sub-name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={fieldClass}
          placeholder="王小明"
        />
        {errors.name ? <p className="mt-1 text-sm text-red-600">{errors.name}</p> : null}
      </div>
      <div>
        <label className="text-sm font-medium text-zinc-700" htmlFor="sub-phone">
          電話
        </label>
        <input
          id="sub-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={fieldClass}
          placeholder="0912 345 678"
        />
        {errors.phone ? <p className="mt-1 text-sm text-red-600">{errors.phone}</p> : null}
      </div>
      <div>
        <label className="text-sm font-medium text-zinc-700" htmlFor="sub-email">
          電子郵件
        </label>
        <input
          id="sub-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={fieldClass}
          placeholder="例如：ming@mail.com"
        />
        {errors.email ? <p className="mt-1 text-sm text-red-600">{errors.email}</p> : null}
      </div>
      <div>
        <label className="text-sm font-medium text-zinc-700" htmlFor="sub-address">
          地址
        </label>
        <textarea
          id="sub-address"
          name="address"
          autoComplete="street-address"
          rows={3}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className={fieldClass}
          placeholder="配送地址"
        />
        {errors.address ? <p className="mt-1 text-sm text-red-600">{errors.address}</p> : null}
      </div>

      {errors.plan_id ? <p className="text-sm text-red-600">{errors.plan_id}</p> : null}
      {submitError ? <p className="text-sm text-red-600">{submitError}</p> : null}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-[#6351dc] py-4 text-base font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4] disabled:opacity-60"
      >
        {loading ? "處理中…" : "立即訂閱"}
      </button>
    </form>
  );
}
