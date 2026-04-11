import { AdminSidebar } from "@/components/admin/AdminSidebar";

export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh w-full flex-1 bg-white">
      <AdminSidebar />
      <main className="min-h-dvh min-w-0 flex-1 border-l border-zinc-100 bg-zinc-50/50 p-6 md:p-8">
        {children}
      </main>
    </div>
  );
}
