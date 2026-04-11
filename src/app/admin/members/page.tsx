import { MembersAdminTable } from "@/components/admin/MembersAdminTable";
import { adminListMembers } from "@/services/admin.service";

export default async function AdminMembersPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  let rows: Awaited<ReturnType<typeof adminListMembers>> = [];
  let error: string | null = null;
  try {
    rows = await adminListMembers();
  } catch (e) {
    error = e instanceof Error ? e.message : "載入失敗";
  }
  const params = searchParams ? await searchParams : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-900">會員管理</h1>
        <p className="mt-1 text-sm text-zinc-500">修改會員資料、發送購物金與查看會員訂閱。</p>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : (
        <MembersAdminTable rows={rows} initialSearch={params?.q ?? ""} />
      )}
    </div>
  );
}
