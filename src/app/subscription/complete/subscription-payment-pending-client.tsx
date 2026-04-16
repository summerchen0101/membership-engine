"use client";

import Link from "next/link";

/** 已於綠界選擇非即時付款並取號、尚待入帳時的完成頁變體。 */
export function SubscriptionPaymentPendingClient() {
  return (
    <div className="relative mx-auto flex max-w-[560px] flex-col items-center gap-6 text-center">
      <header className="space-y-3">
        <p className="text-sm font-semibold tracking-[0.14em] text-[#6351dc]">
          已取號，尚待繳費入帳
        </p>
        <h1 className="text-[2rem] font-black tracking-[-0.04em] text-zinc-900 sm:text-[2.2rem]">
          付款成功後，訂單即成立
        </h1>
        <p className="text-base leading-8 text-zinc-500">
          您已在綠界選擇 ATM、超商代碼等非立即付款方式並完成取號。
          <strong className="font-semibold text-zinc-700">
            請於繳費截止時間前完成付款；待銀行或超商實際入帳成功後，本訂單始視為正式成立
          </strong>
          ，我們將再寄發訂單確認通知。入帳所需時間可能為數分鐘至數個工作天（依通路而定），請留意簡訊、Email
          或綠界頁面所示之繳費資訊。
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
