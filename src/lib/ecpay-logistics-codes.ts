export type EcpayLogisticsType = "CVS" | "HOME";

export const ECPAY_CVS_SUB_TYPES = [
  "UNIMARTC2C",
  "FAMIC2C",
  "HILIFEC2C",
  "OKMARTC2C",
  "UNIMARTFREEZE",
] as const;
export type EcpayCvsSubType = (typeof ECPAY_CVS_SUB_TYPES)[number];

export const ECPAY_HOME_SUB_TYPES = ["TCAT", "POST"] as const;
export type EcpayHomeSubType = (typeof ECPAY_HOME_SUB_TYPES)[number];

export type EcpayLogisticsSubType = EcpayCvsSubType | EcpayHomeSubType;

const CVS_SUBTYPE_ALIASES: Record<string, EcpayCvsSubType> = {
  UNIMART: "UNIMARTC2C",
  UNIMARTC2C: "UNIMARTC2C",
  FAMI: "FAMIC2C",
  FAMIC2C: "FAMIC2C",
  HILIFE: "HILIFEC2C",
  HILIFEC2C: "HILIFEC2C",
  OKMART: "OKMARTC2C",
  OKMARTC2C: "OKMARTC2C",
  UNIMARTFREEZE: "UNIMARTFREEZE",
};

const HOME_SUBTYPE_ALIASES: Record<string, EcpayHomeSubType> = {
  TCAT: "TCAT",
  POST: "POST",
};

export function normalizeEcpayLogisticsType(
  value: string | null | undefined,
  fallback: EcpayLogisticsType = "CVS",
): EcpayLogisticsType {
  const v = (value ?? "").trim().toUpperCase();
  if (v === "HOME") return "HOME";
  if (v === "CVS") return "CVS";
  return fallback;
}

export function normalizeEcpayLogisticsSubType(
  value: string | null | undefined,
  logisticsType: EcpayLogisticsType,
): EcpayLogisticsSubType {
  const v = (value ?? "").trim().toUpperCase();
  if (logisticsType === "HOME") {
    return HOME_SUBTYPE_ALIASES[v] ?? "TCAT";
  }
  return CVS_SUBTYPE_ALIASES[v] ?? "UNIMARTC2C";
}

export function isEcpayCvsSubType(
  value: string | null | undefined,
): value is EcpayCvsSubType {
  const v = (value ?? "").trim().toUpperCase();
  return v in CVS_SUBTYPE_ALIASES;
}

export function ecpayLogisticsLabelFromSubType(
  value: string | null | undefined,
): string {
  const v = (value ?? "").trim().toUpperCase();
  if (v === "UNIMARTFREEZE" || (v.startsWith("UNIMART") && v.includes("FREEZE")))
    return "7-ELEVEN 冷凍店取";
  if (v.startsWith("UNIMART")) return "7-ELEVEN";
  if (v.startsWith("FAMI")) return "全家";
  if (v.startsWith("HILIFE")) return "萊爾富";
  if (v.startsWith("OKMART")) return "OK Mart";
  if (v === "TCAT") return "黑貓";
  if (v === "POST") return "郵局";
  return "—";
}

/** Operator-facing label (docs: display-rules — Admin column). */
export function ecpayLogisticsAdminLabel(
  logisticsType: EcpayLogisticsType | null,
  subtype: string | null | undefined,
): string {
  const v = (subtype ?? "").trim().toUpperCase();
  if (logisticsType === "HOME") {
    if (v === "POST") return "Home Delivery / Post";
    if (v === "TCAT") return "Home Delivery / Black Cat";
    return "Home Delivery";
  }
  if (logisticsType === "CVS") {
    if (v === "UNIMARTFREEZE" || (v.startsWith("UNIMART") && v.includes("FREEZE")))
      return "ECPay CVS / 7-ELEVEN Frozen";
    if (v.startsWith("UNIMART") || v === "UNIMARTC2C") return "ECPay CVS / 7-ELEVEN";
    if (v.startsWith("FAMI") || v === "FAMIC2C") return "ECPay CVS / FamilyMart";
    if (v.startsWith("HILIFE") || v === "HILIFEC2C") return "ECPay CVS / Hi-Life";
    if (v.startsWith("OKMART") || v === "OKMARTC2C") return "ECPay CVS / OK Mart";
    return "ECPay CVS";
  }
  return "—";
}
