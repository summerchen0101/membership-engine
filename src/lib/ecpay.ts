import crypto from "crypto";

const DEFAULT_STAGE_CONFIG = {
  merchantId: "2000132",
  hashKey: "ejCk326UnaZWKisg",
  hashIv: "q9jcZX8Ib9LM8wYk",
  actionUrl: "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5",
} as const;

export type EcpayCheckoutParams = Record<string, string>;

function buildSortedQuery(
  params: EcpayCheckoutParams,
  options?: { includeEmpty?: boolean },
): string {
  const includeEmpty = options?.includeEmpty === true;
  return Object.entries(params)
    .filter(([key]) => key !== "CheckMacValue")
    .filter(([, value]) => value != null && value !== undefined && (includeEmpty || value !== ""))
    .sort(([a], [b]) => (a === b ? 0 : a > b ? 1 : -1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

export function getEcpayConfig() {
  const stage = process.env.ECPAY_STAGE !== "false";
  return {
    merchantId: process.env.ECPAY_MERCHANT_ID || DEFAULT_STAGE_CONFIG.merchantId,
    hashKey: process.env.ECPAY_HASH_KEY || DEFAULT_STAGE_CONFIG.hashKey,
    hashIv: process.env.ECPAY_HASH_IV || DEFAULT_STAGE_CONFIG.hashIv,
    actionUrl: stage
      ? "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5"
      : "https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5",
  };
}

function dotNetUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .toLowerCase()
    .replace(/%20/g, "+")
    .replace(/%2d/g, "-")
    .replace(/%5f/g, "_")
    .replace(/%2e/g, ".")
    .replace(/%21/g, "!")
    .replace(/%2a/g, "*")
    .replace(/%28/g, "(")
    .replace(/%29/g, ")");
}

export function generateEcpayCheckMacValue(
  params: EcpayCheckoutParams,
  options?: { includeEmpty?: boolean },
): string {
  const { hashKey, hashIv } = getEcpayConfig();
  const sorted = buildSortedQuery(params, options);
  const raw = `HashKey=${hashKey}&${sorted}&HashIV=${hashIv}`;
  const encoded = dotNetUrlEncode(raw);
  return crypto.createHash("sha256").update(encoded).digest("hex").toUpperCase();
}

export function buildEcpayCheckMacDebug(params: EcpayCheckoutParams): {
  sortedQuery: string;
  raw: string;
  encoded: string;
  checkMacValue: string;
} {
  const { hashKey, hashIv } = getEcpayConfig();
  const sortedQuery = buildSortedQuery(params);
  const raw = `HashKey=${hashKey}&${sortedQuery}&HashIV=${hashIv}`;
  const encoded = dotNetUrlEncode(raw);
  const checkMacValue = crypto.createHash("sha256").update(encoded).digest("hex").toUpperCase();
  return { sortedQuery, raw, encoded, checkMacValue };
}

export function verifyEcpayCheckMacValue(payload: Record<string, string>): boolean {
  const actual = payload.CheckMacValue;
  if (!actual) return false;
  return generateEcpayCheckMacValue(payload, { includeEmpty: true }) === actual;
}

export function formatEcpayTradeDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
  return parts.replace(" ", " ").replaceAll("-", "/");
}

export function generateMerchantTradeNo(date = new Date()): string {
  const base = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(/[^\d]/g, "")
    .slice(0, 14);
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `NC${base}${suffix}`.slice(0, 20);
}

export function buildEcpayAutoSubmitHtml(action: string, fields: EcpayCheckoutParams): string {
  const inputs = Object.entries(fields)
    .map(
      ([key, value]) =>
        `<input type="hidden" name="${key.replaceAll('"', "&quot;")}" value="${value.replaceAll('"', "&quot;")}" />`,
    )
    .join("");

  return `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>前往綠界付款</title>
    <style>
      body { font-family: Arial, "Noto Sans TC", sans-serif; background:#f4efe8; color:#18181b; display:flex; min-height:100vh; align-items:center; justify-content:center; margin:0; padding:24px; }
      .card { width:min(460px, 100%); background:#fff; border:1px solid #ece7df; border-radius:24px; padding:28px; box-shadow:0 12px 32px rgba(51,36,21,.06); text-align:center; }
      .eyebrow { font-size:12px; letter-spacing:.24em; font-weight:700; color:#6d5ce8; }
      h1 { margin:10px 0 12px; font-size:28px; line-height:1.2; }
      p { margin:0; color:#5f5a54; line-height:1.8; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="eyebrow">NUTS & CO.</div>
      <h1>正在前往綠界付款</h1>
      <p>頁面將自動跳轉到綠界測試金流。</p>
      <form id="ecpay-form" method="post" action="${action}">
        ${inputs}
      </form>
    </div>
    <script>document.getElementById("ecpay-form").submit();</script>
  </body>
</html>`;
}
