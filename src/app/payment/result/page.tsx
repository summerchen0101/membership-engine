import { formatMoney } from "@/lib/format-money";
import { getOrderById } from "@/lib/payments";
import Link from "next/link";

export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams?: Promise<{ orderId?: string }>;
}) {
  const params = searchParams ? await searchParams : undefined;
  const orderId = params?.orderId?.trim();
  const order = orderId ? await getOrderById(orderId) : null;

  return (
    <div className="mx-auto flex max-w-[840px] flex-col gap-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">付款結果</p>
        <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
          {order?.status === "paid" || order?.status === "fulfilled" ? "付款完成" : "付款處理中"}
        </h1>
        <p className="text-base leading-8 text-zinc-500">
          {order?.status === "paid" || order?.status === "fulfilled"
            ? "我們已收到你的付款，後續會依訂閱流程安排出貨與通知。"
            : "如果你剛完成付款，系統可能還需要幾秒鐘更新狀態；可稍後再回來確認。"}
        </p>
      </header>

      <section className="rounded-[28px] border border-[#e8e0d5] bg-white p-7 shadow-[0_12px_30px_rgba(36,26,77,0.06)]">
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-[20px] bg-[#faf7f2] px-5 py-4">
            <span className="text-sm font-semibold text-zinc-600">訂單狀態</span>
            <span className="text-sm font-bold text-zinc-900">{order?.status ?? "查無訂單"}</span>
          </div>
          {order ? (
            <>
              <div className="flex items-center justify-between rounded-[20px] border border-[#eee5da] px-5 py-4">
                <span className="text-sm font-semibold text-zinc-600">訂單編號</span>
                <span className="font-mono text-sm font-bold text-zinc-900">{order.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <div className="flex items-center justify-between rounded-[20px] border border-[#eee5da] px-5 py-4">
                <span className="text-sm font-semibold text-zinc-600">應付金額</span>
                <span className="text-sm font-bold text-zinc-900">{formatMoney(order.total_cents, order.currency)}</span>
              </div>
            </>
          ) : null}
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="inline-flex h-13 flex-1 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-6 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50"
        >
          回到首頁
        </Link>
        {order && order.status !== "paid" && order.status !== "fulfilled" ? (
          <a
            href={`/api/payments/ecpay/checkout?orderId=${encodeURIComponent(order.id)}`}
            className="inline-flex h-13 flex-1 items-center justify-center rounded-full bg-[#2f9e69] px-6 text-sm font-bold text-white shadow-[0_18px_40px_rgba(47,158,105,0.24)] transition hover:bg-[#27885a]"
          >
            重新前往付款
          </a>
        ) : null}
      </div>
    </div>
  );
}
