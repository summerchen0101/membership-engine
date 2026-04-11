import { SubscriptionDetailCard } from "@/components/admin/SubscriptionDetailCard";
import { adminGetSubscription } from "@/services/admin.service";
import Link from "next/link";
import { notFound } from "next/navigation";

type PageProps = { params: Promise<{ id: string }> };

export default async function AdminSubscriptionDetailPage({ params }: PageProps) {
  const { id } = await params;
  let subscription: Awaited<ReturnType<typeof adminGetSubscription>> = null;
  try {
    subscription = await adminGetSubscription(id);
  } catch {
    notFound();
  }
  if (!subscription) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/subscriptions" className="text-sm font-medium text-violet-600 hover:underline">
          ← 訂閱列表
        </Link>
        <h1 className="mt-4 text-2xl font-semibold text-zinc-900">訂閱詳情</h1>
        <p className="mt-1 font-mono text-sm text-zinc-500">{subscription.id}</p>
      </div>
      <SubscriptionDetailCard subscription={subscription} />
    </div>
  );
}
