import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { LogisticsProvider, Order } from "@/types/database";

export type ShipmentRequest = {
  order: Order;
  provider: LogisticsProvider;
  shipping_method?: string | null;
  tracking_number?: string | null;
  weight_kg?: number | null;
};

export type ShipmentResult = {
  shipping_carrier: string;
  shipping_method: string | null;
  shipment_no: string | null;
  tracking_number: string | null;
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

async function createEcpayCvsShipment(): Promise<ShipmentResult> {
  throw new Error("ECPAY_LOGISTICS_NOT_IMPLEMENTED");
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
