import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 py-24 dark:bg-black">
      <main className="max-w-lg space-y-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
          membership-engine
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          訂閱會員引擎 MVP
        </h1>
        <p className="text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          使用 mock 資料即可本地體驗：訂閱週期、出貨前確認、加購與購物金流程。接上 Supabase 時請套用{" "}
          <code className="rounded bg-zinc-200 px-1 py-0.5 text-sm dark:bg-zinc-800">supabase/migrations</code>{" "}
          內的 SQL。
        </p>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/subscription/confirm"
            className="inline-flex h-11 items-center justify-center rounded-2xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-500"
          >
            開啟確認頁（Demo 訂閱）
          </Link>
          <Link
            href="/api/subscription/demo"
            className="text-sm font-medium text-violet-700 underline-offset-4 hover:underline dark:text-violet-300"
          >
            檢視 JSON API
          </Link>
        </div>
      </main>
    </div>
  );
}
