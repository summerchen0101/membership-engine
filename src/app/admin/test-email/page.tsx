import { TestEmailCard } from "@/components/admin/TestEmailCard";

export default function AdminTestEmailPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">測試寄信</h1>
        <p className="mt-1 text-sm text-zinc-500">驗證 Resend API 與寄件人設定是否可正常送信。</p>
      </div>

      <TestEmailCard />
    </div>
  );
}
