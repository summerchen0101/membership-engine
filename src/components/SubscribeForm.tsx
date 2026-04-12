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
  const [deliveryMethod, setDeliveryMethod] = useState<"home_delivery" | "cvs_pickup">("home_delivery");
  const [cvsSubtype, setCvsSubtype] = useState<"UNIMARTC2C" | "FAMIC2C" | "OKMARTC2C">("UNIMARTC2C");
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
      delivery_method: deliveryMethod,
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [selectedPlanId, name, phone, email, address, deliveryMethod]);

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
          delivery_method: deliveryMethod,
          cvs_subtype: deliveryMethod === "cvs_pickup" ? cvsSubtype : undefined,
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
        <p className="text-sm font-medium text-zinc-700">配送方式</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setDeliveryMethod("home_delivery")}
            className={`rounded-[22px] border px-4 py-4 text-left transition ${
              deliveryMethod === "home_delivery"
                ? "border-[#6351dc] bg-[#f4f1ff] shadow-[0_12px_24px_rgba(99,81,220,0.08)]"
                : "border-[#e2dacf] bg-white hover:border-[#cbc0f6]"
            }`}
          >
            <p className="text-sm font-bold text-zinc-900">宅配到府</p>
            <p className="mt-1 text-sm leading-6 text-zinc-500">直接配送到你的地址，訂購時先填收件地址。</p>
          </button>
          <button
            type="button"
            onClick={() => setDeliveryMethod("cvs_pickup")}
            className={`rounded-[22px] border px-4 py-4 text-left transition ${
              deliveryMethod === "cvs_pickup"
                ? "border-[#6351dc] bg-[#f4f1ff] shadow-[0_12px_24px_rgba(99,81,220,0.08)]"
                : "border-[#e2dacf] bg-white hover:border-[#cbc0f6]"
            }`}
          >
            <p className="text-sm font-bold text-zinc-900">超商取貨</p>
            <p className="mt-1 text-sm leading-6 text-zinc-500">送出訂單後再選門市，可使用綠界超商物流選店。</p>
          </button>
        </div>
        {errors.delivery_method ? <p className="mt-1 text-sm text-red-600">{errors.delivery_method}</p> : null}
      </div>
      {deliveryMethod === "cvs_pickup" ? (
        <div>
          <label className="text-sm font-medium text-zinc-700" htmlFor="sub-cvs-subtype">
            超商品牌
          </label>
          <select
            id="sub-cvs-subtype"
            value={cvsSubtype}
            onChange={(e) => setCvsSubtype(e.target.value as typeof cvsSubtype)}
            className={fieldClass}
          >
            <option value="UNIMARTC2C">7-ELEVEN</option>
            <option value="FAMIC2C">全家</option>
            <option value="OKMARTC2C">OK</option>
          </select>
          <p className="mt-1 text-sm text-zinc-500">送出訂購後可再更換門市，不會先綁死。</p>
        </div>
      ) : null}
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
      {deliveryMethod === "home_delivery" ? (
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
      ) : (
        <div className="rounded-[22px] border border-dashed border-[#d9d1c4] bg-[#faf7f2] px-4 py-4 text-sm text-zinc-500">
          超商取貨不需要先填地址。送出訂單後，我們會引導你選擇取貨門市。
        </div>
      )}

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
