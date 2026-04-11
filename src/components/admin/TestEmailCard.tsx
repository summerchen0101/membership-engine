"use client";

import { useState } from "react";

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function TestEmailCard() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(template: "default" | "order-created") {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), template }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "寄送失敗");
        return;
      }
      setMessage(
        template === "order-created"
          ? `通知信測試版已寄到 ${email.trim()}`
          : `測試信已寄到 ${email.trim()}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-zinc-900">測試寄信</h2>
      <p className="mt-1 text-sm text-zinc-500">
        輸入一個收件信箱，立即測試目前 Resend 與 `EMAIL_FROM` 設定是否正常。
      </p>

      <label className="mt-5 block text-xs font-medium text-zinc-600">
        收件 Email
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
          placeholder="you@example.com"
          className={fieldClass}
        />
      </label>

      {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy || !email.trim()}
          onClick={() => void submit("default")}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
        >
          {busy ? "寄送中…" : "送出測試信"}
        </button>
        <button
          type="button"
          disabled={busy || !email.trim()}
          onClick={() => void submit("order-created")}
          className="rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-700 hover:bg-violet-100 disabled:opacity-50"
        >
          {busy ? "寄送中…" : "發送通知信測試"}
        </button>
      </div>
    </div>
  );
}
