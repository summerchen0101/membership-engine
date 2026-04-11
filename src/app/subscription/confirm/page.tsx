import { Suspense } from "react";
import { SubscriptionConfirmClient } from "./confirm-client";

export default function SubscriptionConfirmPage() {
  return (
    <div className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#f4f1ea] px-5 py-7 text-zinc-900 sm:px-8 lg:px-10 lg:py-8">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-[radial-gradient(circle_at_82%_88%,rgba(96,78,217,0.10),transparent_24%),radial-gradient(circle_at_84%_96%,rgba(96,78,217,0.16),transparent_18%)]" />
      <div className="pointer-events-none absolute -right-28 bottom-[-7rem] h-[26rem] w-[26rem] rounded-full border-[58px] border-white/50" />
      <Suspense
        fallback={
          <div className="relative mx-auto max-w-[1040px] rounded-[28px] border border-white/70 bg-white/80 p-8 text-zinc-600 shadow-[0_18px_50px_rgba(36,26,77,0.08)] backdrop-blur">
            載入中…
          </div>
        }
      >
        <SubscriptionConfirmClient />
      </Suspense>
    </div>
  );
}
