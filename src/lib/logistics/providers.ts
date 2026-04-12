import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  buildEcpayLogisticsDebug,
  compactEcpayLogisticsParams,
  generateEcpayLogisticsCheckMacValue,
  getEcpayLogisticsConfig,
  parseEcpayLogisticsResponseText,
} from "@/lib/ecpay-logistics";
import type { LogisticsProvider, Order } from "@/types/database";

export type ShipmentRequest = {
  order: Order;
  provider: LogisticsProvider;
  shipping_method?: string | null;
  tracking_number?: string | null;
  weight_kg?: number | null;
  goods_amount_cents?: number | null;
  cvs_store_id?: string | null;
  cvs_store_name?: string | null;
  cvs_store_address?: string | null;
};

export type ShipmentResult = {
  shipping_carrier: string;
  shipping_method: string | null;
  shipment_no: string | null;
  tracking_number: string | null;
  cvs_store_id?: string | null;
  cvs_store_name?: string | null;
  cvs_store_address?: string | null;
  metadata?: Record<string, unknown>;
};

type HctResponseRow = {
  Num?: string;
  success?: string;
  edelno?: string;
  epino?: string;
  erstno?: string;
  eqamt?: string;
  image?: string | null;
  ErrMsg?: string | null;
};

type EcpayStoreSubtype = "UNIMART" | "FAMI" | "UNIMARTC2C" | "FAMIC2C" | "OKMARTC2C";

const ECPAY_TEST_STORES: Record<EcpayStoreSubtype, { id: string; name: string; address: string }> = {
  UNIMART: { id: "131386", name: "7-ELEVEN 測試門市", address: "綠界測試門市（7-ELEVEN）" },
  FAMI: { id: "006598", name: "全家測試門市", address: "綠界測試門市（全家）" },
  UNIMARTC2C: { id: "131386", name: "7-ELEVEN 測試門市", address: "綠界測試門市（7-ELEVEN）" },
  FAMIC2C: { id: "006598", name: "全家測試門市", address: "綠界測試門市（全家）" },
  OKMARTC2C: { id: "1328", name: "OK 測試門市", address: "綠界測試門市（OK）" },
};

function getAppUrl(): string {
  return process.env.APP_URL?.trim().replace(/\/$/, "") ?? "";
}

function getHctConfig() {
  return {
    company: process.env.HCT_COMPANY?.trim() ?? "test",
    password: process.env.HCT_PASSWORD?.trim() ?? "test1",
    customerCode: process.env.HCT_CUSTOMER_CODE?.trim() ?? "",
    shipperName: process.env.HCT_SHIPPER_NAME?.trim() ?? "Nuts & Co.",
    shipperPhone: process.env.HCT_SHIPPER_PHONE?.trim() ?? "",
    shipperPhone2: process.env.HCT_SHIPPER_PHONE_2?.trim() ?? "",
    shipperAddress: process.env.HCT_SHIPPER_ADDRESS?.trim() ?? "",
    stationNo: process.env.HCT_STATION_NO?.trim() ?? "",
    serviceUrl:
      process.env.HCT_API_BASE_URL?.trim() ||
      "https://Hctrt.hct.com.tw/EDI_WebService2/Service1.asmx",
  };
}

function nowTaipeiTradeDate(date = new Date()): string {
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
  return parts.replaceAll("-", "/");
}

function sanitizeEcpayName(input: string | null | undefined, fallback: string): string {
  const cleaned = (input ?? "")
    .replace(/\s+/g, "")
    .replace(/[^A-Za-z\u4E00-\u9FFF]/g, "");
  const value = cleaned || fallback;
  return value.slice(0, 10);
}

function sanitizeGoodsName(input: string): string {
  const cleaned = input
    .replace(/[\^'`!@#%&*+\\”"<>|_\[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  let bytes = 0;
  let result = "";
  for (const ch of cleaned) {
    const next = /[^\u0000-\u00ff]/.test(ch) ? 2 : 1;
    if (bytes + next > 50) break;
    result += ch;
    bytes += next;
  }
  return result;
}

function pickEcpaySubtype(method: string | null | undefined): EcpayStoreSubtype {
  const normalized = (method ?? "").toLowerCase();
  if (normalized.includes("unimartc2c") || normalized.includes("unimart_c2c")) return "UNIMARTC2C";
  if (normalized.includes("famic2c") || normalized.includes("fami_c2c")) return "FAMIC2C";
  if (normalized.includes("okmartc2c") || normalized.includes("okmart_c2c")) return "OKMARTC2C";
  if (normalized.includes("fami")) return "FAMI";
  return "UNIMART";
}

function buildEcpayMerchantTradeNo(order: Order, date = new Date()): string {
  const taipei = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(/[^\d]/g, "");
  return `LG${taipei}${order.id.slice(0, 8)}`.slice(0, 20);
}

function buildLogisticsCallbackUrl() {
  const appUrl = getAppUrl();
  if (!appUrl) throw new Error("APP_URL_REQUIRED_FOR_LOGISTICS");
  return `${appUrl}/api/logistics/ecpay/return`;
}

async function queryEcpayLogisticsOrder(merchantTradeNo: string) {
  const config = getEcpayLogisticsConfig();
  const params = compactEcpayLogisticsParams({
    MerchantID: config.merchantId,
    MerchantTradeNo: merchantTradeNo,
    TimeStamp: String(Math.floor(Date.now() / 1000)),
    PlatformID: "",
  });
  const checkMacValue = generateEcpayLogisticsCheckMacValue(params);
  const body = new URLSearchParams({ ...params, CheckMacValue: checkMacValue }).toString();
  const response = await fetch(config.queryUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ECPAY_LOGISTICS_QUERY_HTTP_${response.status}:${text}`);
  }
  return Object.fromEntries(new URLSearchParams(text)) as Record<string, string>;
}

function normalizeWeightKg(weightKg: number | null | undefined, order: Order): string {
  if (typeof weightKg === "number" && Number.isFinite(weightKg) && weightKg > 0) {
    return String(Math.max(1, Math.round(weightKg)));
  }
  const metadataWeight = typeof order.metadata?.shipping_weight_kg === "number"
    ? order.metadata.shipping_weight_kg
    : null;
  if (typeof metadataWeight === "number" && metadataWeight > 0) {
    return String(Math.max(1, Math.round(metadataWeight)));
  }
  return "1";
}

async function createHctShipment(input: ShipmentRequest): Promise<ShipmentResult> {
  const { order } = input;
  const config = getHctConfig();
  if (!order.recipient_name || !order.recipient_phone || !order.shipping_address) {
    throw new Error("HCT_RECIPIENT_REQUIRED");
  }

  const payload = [
    {
      epino: order.id.slice(0, 30),
      ercsig: order.recipient_name,
      ertel1: order.recipient_phone,
      ertel2: "",
      eraddr: order.shipping_address,
      ejamt: "1",
      eqamt: normalizeWeightKg(input.weight_kg, order),
      esdate: "",
      escsno: config.customerCode,
      esstno: config.stationNo,
      edelno: "",
      etcsig: config.shipperName,
      ettel1: config.shipperPhone,
      ettel2: config.shipperPhone2,
      etaddr: config.shipperAddress,
      eddate: "",
      eqmny: "0",
      eprdct: "11",
      emark: "",
      eprdcl2: "001",
      egamt: "",
    },
  ];

  const jsonPayload = JSON.stringify(payload);
  const escapedJson = jsonPayload
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const soapBody = `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
               xmlns:xsd="http://www.w3.org/2001/XMLSchema"
               xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <TransData_Json xmlns="http://tempuri.org/">
      <Company>${config.company}</Company>
      <password>${config.password}</password>
      <json>${escapedJson}</json>
    </TransData_Json>
  </soap:Body>
</soap:Envelope>`;

  console.info("[hct][transdata] request", {
    at: new Date().toISOString(),
    serviceUrl: config.serviceUrl,
    company: config.company,
    payload,
    stationNo: config.stationNo,
    customerCode: config.customerCode,
  });

  const response = await fetch(config.serviceUrl, {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: "http://tempuri.org/TransData_Json",
      Referer: getAppUrl() || "http://localhost:3000",
    },
    body: soapBody,
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`HCT_HTTP_${response.status}:${text}`);
  }

  const resultMatch = text.match(/<TransData_JsonResult>([\s\S]*?)<\/TransData_JsonResult>/);
  if (!resultMatch) {
    throw new Error(`HCT_PARSE_ERROR:${text}`);
  }

  let rows: HctResponseRow[] = [];
  try {
    const jsonText = resultMatch[1]
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
    rows = JSON.parse(jsonText) as HctResponseRow[];
  } catch {
    throw new Error(`HCT_PARSE_ERROR:${text}`);
  }

  const row = rows[0];
  if (!row) throw new Error("HCT_EMPTY_RESPONSE");
  if (row.success !== "Y" && row.success !== "R") {
    throw new Error(row.ErrMsg?.trim() || "HCT_CREATE_FAILED");
  }

  console.info("[hct][transdata] response", {
    at: new Date().toISOString(),
    row,
  });

  return {
    shipping_carrier: "hct",
    shipping_method: input.shipping_method ?? "home_delivery",
    shipment_no: row.edelno ?? null,
    tracking_number: row.edelno ?? null,
    metadata: {
      hct: {
        response: row,
      },
    },
  };
}

async function createEcpayCvsShipment(input: ShipmentRequest): Promise<ShipmentResult> {
  const { order } = input;
  const config = getEcpayLogisticsConfig();
  if (!config.merchantId || !config.hashKey || !config.hashIv) {
    throw new Error("ECPAY_LOGISTICS_CONFIG_MISSING");
  }
  if (!order.recipient_name || !order.recipient_phone) {
    throw new Error("ECPAY_CVS_RECEIVER_REQUIRED");
  }
  const receiverCellPhone = order.recipient_phone.replace(/[^\d]/g, "");
  if (!/^09\d{8}$/.test(receiverCellPhone)) {
    throw new Error("ECPAY_CVS_RECEIVER_CELLPHONE_REQUIRED");
  }

  const subtype = pickEcpaySubtype(input.shipping_method);
  const store = ECPAY_TEST_STORES[subtype];
  const merchantTradeNo = buildEcpayMerchantTradeNo(order);
  const goodsAmount =
    typeof input.goods_amount_cents === "number" && Number.isFinite(input.goods_amount_cents)
      ? Math.round(input.goods_amount_cents)
      : order.total_cents;
  if (goodsAmount < 1 || goodsAmount > 20000) {
    throw new Error("ECPAY_CVS_GOODS_AMOUNT_INVALID");
  }
  const isC2C = subtype.endsWith("C2C");

  const goodsSource =
    order.metadata?.lines && Array.isArray(order.metadata.lines)
      ? order.metadata.lines
          .map((line) => {
            const row = line as { name?: string; quantity?: number };
            return row.name ? `${row.name}x${row.quantity ?? 1}` : "";
          })
          .filter(Boolean)
          .join(" ")
      : "";

  const senderCellPhone = config.senderCellPhone || config.senderPhone.replace(/[^\d]/g, "");
  if (isC2C && !/^09\d{8}$/.test(senderCellPhone)) {
    throw new Error("ECPAY_C2C_SENDER_CELLPHONE_REQUIRED");
  }

  const rawParams = {
    MerchantID: config.merchantId,
    MerchantTradeNo: merchantTradeNo,
    MerchantTradeDate: nowTaipeiTradeDate(),
    LogisticsType: "CVS",
    LogisticsSubType: subtype,
    GoodsAmount: String(goodsAmount),
    CollectionAmount: "0",
    IsCollection: "N",
    GoodsName: sanitizeGoodsName(goodsSource || "會員訂購商品"),
    SenderName: sanitizeEcpayName(config.senderName, "堅果之間"),
    SenderPhone: config.senderPhone,
    SenderCellPhone: senderCellPhone,
    ReceiverName: sanitizeEcpayName(order.recipient_name, "測試會員"),
    ReceiverPhone: order.recipient_phone,
    ReceiverCellPhone: receiverCellPhone,
    ReceiverEmail: order.recipient_email ?? "",
    TradeDesc: "NutsCoLogistics",
    ServerReplyURL: buildLogisticsCallbackUrl(),
    ClientReplyURL: `${getAppUrl()}/admin/orders/${order.id}`,
    Remark: "subscription-order",
    PlatformID: "",
    ReceiverStoreID: input.cvs_store_id?.trim() || order.cvs_store_id || store.id,
    ReturnStoreID: "",
  };
  const params = compactEcpayLogisticsParams(rawParams);
  const checkMacValue = generateEcpayLogisticsCheckMacValue(params);
  const debug = buildEcpayLogisticsDebug(params);

  console.info("[ecpay][logistics][create] payload", {
    at: new Date().toISOString(),
    orderId: order.id,
    subtype,
    params: { ...params, CheckMacValue: checkMacValue },
    ...debug,
  });

  const response = await fetch(config.createUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...params, CheckMacValue: checkMacValue }).toString(),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`ECPAY_LOGISTICS_HTTP_${response.status}:${text}`);
  }

  const parsed = parseEcpayLogisticsResponseText(text);
  if (!parsed.ok) {
    throw new Error(`ECPAY_LOGISTICS_CREATE_FAILED:${parsed.message}`);
  }

  let queryFields: Record<string, string> | null = null;
  try {
    queryFields = await queryEcpayLogisticsOrder(merchantTradeNo);
  } catch (error) {
    console.warn("[ecpay][logistics][query] failed", {
      at: new Date().toISOString(),
      merchantTradeNo,
      error: error instanceof Error ? error.message : "UNKNOWN",
    });
  }

  return {
    shipping_carrier: "ecpay_cvs",
    shipping_method: input.shipping_method ?? `${subtype.toLowerCase()}_b2c`,
    shipment_no: queryFields?.ShipmentNo ?? parsed.fields.ShipmentNo ?? null,
    tracking_number:
      queryFields?.ShipmentNo ??
      parsed.fields.ShipmentNo ??
      queryFields?.CVSPaymentNo ??
      parsed.fields.CVSPaymentNo ??
      null,
    cvs_store_id: input.cvs_store_id?.trim() || order.cvs_store_id || store.id,
    cvs_store_name: input.cvs_store_name?.trim() || order.cvs_store_name || store.name,
    cvs_store_address: input.cvs_store_address?.trim() || order.cvs_store_address || store.address,
    metadata: {
      ecpay: {
        merchant_trade_no: merchantTradeNo,
        logistics_id: parsed.fields.AllPayLogisticsID ?? null,
        cvs_payment_no: queryFields?.CVSPaymentNo ?? parsed.fields.CVSPaymentNo ?? null,
        cvs_validation_no: queryFields?.CVSValidationNo ?? parsed.fields.CVSValidationNo ?? null,
        query: queryFields,
        create_response: parsed.fields,
        store: {
          id: input.cvs_store_id?.trim() || order.cvs_store_id || store.id,
          name: input.cvs_store_name?.trim() || order.cvs_store_name || store.name,
          address: input.cvs_store_address?.trim() || order.cvs_store_address || store.address,
          subtype,
        },
      },
    },
  };
}

async function createManualShipment(input: ShipmentRequest): Promise<ShipmentResult> {
  return {
    shipping_carrier: input.provider,
    shipping_method: input.shipping_method ?? null,
    shipment_no: input.tracking_number?.trim() || null,
    tracking_number: input.tracking_number?.trim() || null,
  };
}

export async function createShipment(input: ShipmentRequest): Promise<ShipmentResult> {
  if (input.provider === "hct") return createHctShipment(input);
  if (input.provider === "ecpay_cvs") return createEcpayCvsShipment(input);
  return createManualShipment(input);
}

export async function getOrderForShipment(orderId: string): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Order | null) ?? null;
}
