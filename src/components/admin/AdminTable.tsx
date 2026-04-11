import type { ReactNode } from "react";

type AdminTableProps = {
  children: ReactNode;
  className?: string;
};

export function AdminTable({ children, className = "" }: AdminTableProps) {
  return (
    <div
      className={`overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm ${className}`}
    >
      <table className="w-full min-w-[640px] border-collapse text-left text-sm text-zinc-800">
        {children}
      </table>
    </div>
  );
}

export function AdminTh({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <th
      className={`border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-600 ${className}`}
    >
      {children}
    </th>
  );
}

export function AdminTd({
  children,
  className = "",
  colSpan,
}: {
  children: ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td colSpan={colSpan} className={`border-b border-zinc-100 px-4 py-3 ${className}`}>
      {children}
    </td>
  );
}
