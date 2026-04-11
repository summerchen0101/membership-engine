import { Suspense } from "react";
import { SubscriptionConfirmClient } from "./confirm-client";

export default function SubscriptionConfirmPage() {
  return (
    <div className="min-h-full bg-white px-4 py-12">
      <Suspense
        fallback={
          <div className="mx-auto max-w-2xl rounded-2xl border border-zinc-200 bg-white p-8 text-zinc-600 shadow-sm">
            載入中…
          </div>
        }
      >
        <SubscriptionConfirmClient />
      </Suspense>
    </div>
  );
}
