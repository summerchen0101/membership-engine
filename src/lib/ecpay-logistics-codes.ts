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
  if (v.startsWith("UNIMART")) return "7-ELEVEN";
  if (v.startsWith("FAMI")) return "全家";
  if (v.startsWith("HILIFE")) return "萊爾富";
  if (v.startsWith("OKMART")) return "OK";
  if (v === "TCAT") return "黑貓";
  if (v === "POST") return "郵局";
  return "—";
}
