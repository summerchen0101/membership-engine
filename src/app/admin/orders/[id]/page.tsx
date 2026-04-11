import { OrderDetailCard } from "@/components/admin/OrderDetailCard";
import { adminGetOrder } from "@/services/admin.service";
import Link from "next/link";
import { notFound } from "next/navigation";

type PageProps = { params: Promise<{ id: string }> };

export default async function AdminOrderDetailPage({ params }: PageProps) {
  const { id } = await params;
  let order: Awaited<ReturnType<typeof adminGetOrder>> = null;
  try {
    order = await adminGetOrder(id);
  } catch {
    notFound();
  }
  if (!order) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/orders"
          className="text-sm font-medium text-violet-600 hover:underline"
        >
          ← 訂單列表
        </Link>
        <h1 className="mt-4 text-2xl font-semibold text-zinc-900">訂單明細</h1>
        <p className="mt-1 font-mono text-sm text-zinc-500">{order.id}</p>
      </div>
      <OrderDetailCard order={order} />
    </div>
  );
}
