import { Suspense } from "react";
import { SubscriptionConfirmClient } from "./confirm-client";

export default function SubscriptionConfirmPage() {
  return (
    <div className="min-h-full bg-zinc-50 px-4 py-12 dark:bg-black">
      <Suspense
        fallback={
          <div className="mx-auto max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            載入中…
          </div>
        }
      >
        <SubscriptionConfirmClient />
      </Suspense>
    </div>
  );
}
