"use client";

import Link from "next/link";

/** 付款完成感謝頁。 */
export function SubscriptionCompleteClient() {
  return (
    <div className="relative mx-auto flex max-w-[560px] flex-col items-center gap-6 text-center">
      <header className="space-y-3">
        <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
          訂購完成
        </p>
        <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
          感謝你的訂閱
        </h1>
        <p className="text-base leading-8 text-zinc-500">
          付款已完成，我們已收到你的訂單。確認信將寄至你的電子信箱；後續每期訂購成立前也會再寄出通知。
        </p>
      </header>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/subscribe"
          className="inline-flex h-13 items-center justify-center rounded-full border border-[#ded4c7] bg-white px-8 text-sm font-bold text-zinc-800 shadow-sm transition hover:bg-zinc-50">
          回首頁
        </Link>
        <Link
          href="/subscribe"
          className="inline-flex h-13 items-center justify-center rounded-full bg-[#6351dc] px-8 text-sm font-bold text-white shadow-[0_18px_40px_rgba(99,81,220,0.24)] transition hover:bg-[#5543d4]">
          瀏覽方案
        </Link>
      </div>
    </div>
  );
}
