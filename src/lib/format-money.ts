/**
 * `cents`：金額以「分」為單位的整數（與資料庫一致）。
 * `currency === "TWD"` 時顯示為 `$1,100` 這類台灣常見簡潔格式。
 */
export function formatMoney(cents: number, currency: string, locale = "zh-TW") {
  const yuan = cents / 100;
  if (currency === "TWD") {
    return `$${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 2,
      minimumFractionDigits: Number.isInteger(yuan) ? 0 : 2,
    }).format(yuan)}`;
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(yuan);
}
