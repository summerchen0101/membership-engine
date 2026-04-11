import { TestBillingCard } from "@/components/admin/TestBillingCard";

export default function AdminTestBillingPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">Billing 測試</h1>
        <p className="mt-1 text-sm text-zinc-500">手動檢查或執行今天的 billing job。</p>
      </div>

      <TestBillingCard />
    </div>
  );
}
