import crypto from "crypto";

export type EcpayLogisticsParams = Record<string, string>;
export type EcpayLogisticsV2Envelope = {
  MerchantID: string;
  RqHeader: { Timestamp: number };
  Data: string;
};

export type EcpayLogisticsV2Response<T> = {
  MerchantID: string;
  RpHeader?: { Timestamp?: number | string };
  TransCode: number;
  TransMsg: string;
  Data: T;
};

const DEFAULT_STAGE_ENDPOINTS = {
  createUrl: "https://logistics-stage.ecpay.com.tw/Express/Create",
  queryUrl: "https://logistics-stage.ecpay.com.tw/Helper/QueryLogisticsTradeInfo/V5",
  redirectSelectionUrl: "https://logistics-stage.ecpay.com.tw/Express/v2/RedirectToLogisticsSelection",
  createByTempTradeUrl: "https://logistics-stage.ecpay.com.tw/Express/v2/CreateByTempTrade",
  queryV2Url: "https://logistics-stage.ecpay.com.tw/Express/v2/QueryLogisticsTradeInfo",
  printUniMartC2CUrl: "https://logistics-stage.ecpay.com.tw/Express/PrintUniMartC2COrderInfo",
  printFamiC2CUrl: "https://logistics-stage.ecpay.com.tw/Express/PrintFAMIC2COrderInfo",
  printOkMartC2CUrl: "https://logistics-stage.ecpay.com.tw/Express/PrintOKMARTC2COrderInfo",
} as const;

const DEFAULT_PROD_ENDPOINTS = {
  createUrl: "https://logistics.ecpay.com.tw/Express/Create",
  queryUrl: "https://logistics.ecpay.com.tw/Helper/QueryLogisticsTradeInfo/V5",
  redirectSelectionUrl: "https://logistics.ecpay.com.tw/Express/v2/RedirectToLogisticsSelection",
  createByTempTradeUrl: "https://logistics.ecpay.com.tw/Express/v2/CreateByTempTrade",
  queryV2Url: "https://logistics.ecpay.com.tw/Express/v2/QueryLogisticsTradeInfo",
  printUniMartC2CUrl: "https://logistics.ecpay.com.tw/Express/PrintUniMartC2COrderInfo",
  printFamiC2CUrl: "https://logistics.ecpay.com.tw/Express/PrintFAMIC2COrderInfo",
  printOkMartC2CUrl: "https://logistics.ecpay.com.tw/Express/PrintOKMARTC2COrderInfo",
} as const;

function buildSortedQuery(params: EcpayLogisticsParams, includeEmpty = false): string {
  return Object.entries(params)
    .filter(([key]) => key !== "CheckMacValue")
    .filter(([, value]) => value != null && value !== undefined && (includeEmpty || value !== ""))
    .sort(([a], [b]) => (a === b ? 0 : a > b ? 1 : -1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

export function compactEcpayLogisticsParams(params: EcpayLogisticsParams): EcpayLogisticsParams {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value != null && value !== undefined && value !== ""),
  ) as EcpayLogisticsParams;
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

export function getEcpayLogisticsConfig() {
  const stage = process.env.ECPAY_STAGE !== "false";
  const endpoints = stage ? DEFAULT_STAGE_ENDPOINTS : DEFAULT_PROD_ENDPOINTS;
  return {
    stage,
    merchantId:
      process.env.ECPAY_LOGISTICS_MERCHANT_ID?.trim() ||
      process.env.ECPAY_MERCHANT_ID?.trim() ||
      "",
    hashKey:
      process.env.ECPAY_LOGISTICS_HASH_KEY?.trim() ||
      process.env.ECPAY_HASH_KEY?.trim() ||
      "",
    hashIv:
      process.env.ECPAY_LOGISTICS_HASH_IV?.trim() ||
      process.env.ECPAY_HASH_IV?.trim() ||
      "",
    createUrl: endpoints.createUrl,
    queryUrl: endpoints.queryUrl,
    redirectSelectionUrl: endpoints.redirectSelectionUrl,
    createByTempTradeUrl: endpoints.createByTempTradeUrl,
    queryV2Url: endpoints.queryV2Url,
    printUniMartC2CUrl: endpoints.printUniMartC2CUrl,
    printFamiC2CUrl: endpoints.printFamiC2CUrl,
    printOkMartC2CUrl: endpoints.printOkMartC2CUrl,
    senderName: process.env.ECPAY_LOGISTICS_SENDER_NAME?.trim() || "堅果之間",
    senderPhone:
      process.env.ECPAY_LOGISTICS_SENDER_PHONE?.trim() ||
      process.env.HCT_SHIPPER_PHONE?.trim() ||
      "",
    senderCellPhone: process.env.ECPAY_LOGISTICS_SENDER_CELLPHONE?.trim() || "",
    senderZipCode: process.env.ECPAY_LOGISTICS_SENDER_ZIP_CODE?.trim() || "",
    senderAddress:
      process.env.ECPAY_LOGISTICS_SENDER_ADDRESS?.trim() ||
      process.env.HCT_SHIPPER_ADDRESS?.trim() ||
      "",
  };
}

export function generateEcpayLogisticsCheckMacValue(
  params: EcpayLogisticsParams,
  options?: { includeEmpty?: boolean },
) {
  const { hashKey, hashIv } = getEcpayLogisticsConfig();
  const sorted = buildSortedQuery(params, options?.includeEmpty === true);
  const raw = `HashKey=${hashKey}&${sorted}&HashIV=${hashIv}`;
  const encoded = dotNetUrlEncode(raw);
  return crypto.createHash("md5").update(encoded).digest("hex").toUpperCase();
}

export function verifyEcpayLogisticsCheckMacValue(payload: EcpayLogisticsParams): boolean {
  const actual = payload.CheckMacValue;
  if (!actual) return false;
  return generateEcpayLogisticsCheckMacValue(payload, { includeEmpty: true }) === actual;
}

export function buildEcpayLogisticsDebug(params: EcpayLogisticsParams) {
  const { hashKey, hashIv } = getEcpayLogisticsConfig();
  const sortedQuery = buildSortedQuery(params);
  const raw = `HashKey=${hashKey}&${sortedQuery}&HashIV=${hashIv}`;
  const encoded = dotNetUrlEncode(raw);
  const checkMacValue = crypto.createHash("md5").update(encoded).digest("hex").toUpperCase();
  return { sortedQuery, raw, encoded, checkMacValue };
}

export function parseEcpayLogisticsResponseText(text: string): {
  ok: boolean;
  message: string;
  fields: EcpayLogisticsParams;
} {
  const [flag = "0", rest = ""] = text.split("|", 2);
  if (flag !== "1") {
    return { ok: false, message: rest || text, fields: {} };
  }
  const fields = Object.fromEntries(new URLSearchParams(rest)) as EcpayLogisticsParams;
  return { ok: true, message: "OK", fields };
}

function upperCaseUrlEncode(value: string): string {
  return encodeURIComponent(value).replace(/%[0-9a-f]{2}/g, (m) => m.toUpperCase());
}

export function encryptEcpayLogisticsData(data: unknown): string {
  const { hashKey, hashIv } = getEcpayLogisticsConfig();
  const json = JSON.stringify(data);
  const urlEncoded = upperCaseUrlEncode(json);
  const cipher = crypto.createCipheriv("aes-128-cbc", Buffer.from(hashKey), Buffer.from(hashIv));
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(urlEncoded, "utf8"), cipher.final()]);
  return encrypted.toString("base64");
}

export function decryptEcpayLogisticsData<T = Record<string, unknown>>(cipherText: string): T {
  const { hashKey, hashIv } = getEcpayLogisticsConfig();
  const decipher = crypto.createDecipheriv("aes-128-cbc", Buffer.from(hashKey), Buffer.from(hashIv));
  decipher.setAutoPadding(true);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherText, "base64")),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(decodeURIComponent(decrypted)) as T;
}

export function buildEcpayLogisticsV2Envelope(data: unknown, timestamp = Math.floor(Date.now() / 1000)): EcpayLogisticsV2Envelope {
  const { merchantId } = getEcpayLogisticsConfig();
  return {
    MerchantID: merchantId,
    RqHeader: { Timestamp: timestamp },
    Data: encryptEcpayLogisticsData(data),
  };
}

export async function postEcpayLogisticsV2Json<T = Record<string, unknown>>(
  url: string,
  data: unknown,
): Promise<EcpayLogisticsV2Response<T>> {
  const envelope = buildEcpayLogisticsV2Envelope(data);
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ECPAY_LOGISTICS_V2_HTTP_${response.status}:${text}`);
  }
  let parsed: { MerchantID: string; RpHeader?: { Timestamp?: number | string }; TransCode: number; TransMsg: string; Data: string };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    throw new Error(`ECPAY_LOGISTICS_V2_PARSE_ERROR:${text}`);
  }
  const rawData = parsed.Data;
  if (rawData == null || String(rawData).trim() === "") {
    throw new Error(
      `ECPAY_LOGISTICS_V2_EMPTY_DATA:TransCode=${parsed.TransCode},TransMsg=${parsed.TransMsg}`,
    );
  }
  let decrypted: T;
  try {
    decrypted = decryptEcpayLogisticsData<T>(String(rawData));
  } catch (e) {
    const hint = e instanceof Error ? e.message : String(e);
    throw new Error(
      `ECPAY_LOGISTICS_V2_DECRYPT_FAILED:TransCode=${parsed.TransCode},TransMsg=${parsed.TransMsg},inner=${hint}`,
    );
  }
  return {
    MerchantID: parsed.MerchantID,
    RpHeader: parsed.RpHeader,
    TransCode: parsed.TransCode,
    TransMsg: parsed.TransMsg,
    Data: decrypted,
  };
}
