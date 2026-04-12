import Link from "next/link";

const links = [
  { href: "/admin/members", label: "會員" },
  { href: "/admin/subscriptions", label: "訂閱" },
  { href: "/admin/plans", label: "方案" },
  { href: "/admin/orders", label: "訂單" },
  { href: "/admin/credits", label: "購物金" },
  { href: "/admin/credit-history", label: "購物金紀錄" },
  { href: "/admin/categories", label: "分類" },
  { href: "/admin/products", label: "商品" },
  { href: "/admin/shipments", label: "出貨" },
  { href: "/admin/test-email", label: "測試寄信" },
  { href: "/admin/test-payment", label: "測試金流" },
  { href: "/admin/test-billing", label: "Billing 測試" },
  { href: "/admin/test-logistics", label: "物流測試" },
] as const;

export function AdminSidebar() {
  return (
    <aside className="flex min-h-dvh w-52 shrink-0 flex-col border-r border-zinc-200 bg-white">
      <div className="border-b border-zinc-200 px-4 py-4">
        <Link href="/admin" className="text-sm font-semibold text-zinc-900">
          管理後台
        </Link>
        <p className="mt-0.5 text-xs text-zinc-500">訂閱與訂單</p>
      </div>
      <nav className="flex flex-col gap-0.5 p-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
          >
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="mt-auto border-t border-zinc-200 p-3">
        <Link href="/" className="text-xs text-violet-600 hover:underline">
          ← 回到前台
        </Link>
      </div>
    </aside>
  );
}
