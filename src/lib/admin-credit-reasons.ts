export const ADMIN_CREDIT_REASON_OPTIONS = [
  { code: "birth", label: "生日禮金" },
  { code: "monthly", label: "每月贈金" },
  { code: "other", label: "其他" },
] as const;

export type AdminCreditReasonCode = (typeof ADMIN_CREDIT_REASON_OPTIONS)[number]["code"];

export function formatAdminCreditReason(reason: string | null | undefined): string {
  if (!reason) return "—";

  const [rawCode, ...rest] = reason.split(":");
  const note = rest.join(":").trim();
  const matched = ADMIN_CREDIT_REASON_OPTIONS.find((option) => option.code === rawCode.trim());

  if (!matched) return reason;
  if (!note || note === "—") return matched.label;
  return `${matched.label}：${note}`;
}
