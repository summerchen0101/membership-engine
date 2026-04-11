export function formatMoney(cents: number, currency: string, locale = "zh-TW") {
  if (currency === "TWD") {
    return `${new Intl.NumberFormat(locale, {
      maximumFractionDigits: 0,
    }).format(cents / 100)} 元`;
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}
