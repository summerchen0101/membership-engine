/**
 * 對外以「新台幣／元」操作；資料庫與商業邏輯仍使用「分」（cents）以保持整數精度。
 */

export function yuanToCents(yuan: number | string): number {
  const raw = typeof yuan === "string" ? yuan.replace(/,/g, "").trim() : yuan;
  const n = typeof raw === "string" ? Number.parseFloat(raw) : raw;
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** 表單預填：整數元不帶小數，否則最多兩位小數 */
export function centsToYuanInputValue(cents: number): string {
  if (!Number.isFinite(cents) || cents < 0) return "";
  if (cents === 0) return "0";
  const y = cents / 100;
  if (Number.isInteger(y)) return String(y);
  return y.toFixed(2).replace(/\.?0+$/, "");
}
