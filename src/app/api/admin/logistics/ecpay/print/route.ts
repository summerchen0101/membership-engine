import {
  buildEcpayLogisticsDebug,
  compactEcpayLogisticsParams,
  generateEcpayLogisticsCheckMacValue,
  getEcpayLogisticsConfig,
} from "@/lib/ecpay-logistics";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { NextResponse } from "next/server";

/** Escape attribute text so POST body matches the values used for CheckMacValue. */
function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildAutoSubmitHtml(action: string, fields: Record<string, string>) {
  const inputs = Object.entries(fields)
    .map(
      ([key, value]) =>
        `<input type="hidden" name="${escapeHtmlAttr(key)}" value="${escapeHtmlAttr(value)}" />`,
    )
    .join("");

  return `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>正在開啟綠界託運單</title>
  </head>
  <body>
    <form id="ecpay-logistics-print" method="post" action="${action}">
      ${inputs}
    </form>
    <script>document.getElementById("ecpay-logistics-print").submit();</script>
  </body>
</html>`;
}

function getNestedRecord(root: Record<string, unknown> | null | undefined, keys: string[]): Record<string, unknown> | null {
  let current: unknown = root;
  for (const key of keys) {
    if (!current || typeof current !== "object") return null;
    current = (current as Record<string, unknown>)[key];
  }
  return current && typeof current === "object" ? (current as Record<string, unknown>) : null;
}

function pickPrintAction(subtype: string, config: ReturnType<typeof getEcpayLogisticsConfig>) {
  switch (subtype) {
    case "UNIMARTC2C":
      return config.printUniMartC2CUrl;
    case "FAMIC2C":
      return config.printFamiC2CUrl;
    case "OKMARTC2C":
      return config.printOkMartC2CUrl;
    default:
      throw new Error("ECPAY_PRINT_UNSUPPORTED_SUBTYPE");
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId")?.trim();
  if (!orderId) {
    return new NextResponse("orderId is required", { status: 400 });
  }

  const supabase = createServiceRoleClient();
  const { data: order, error } = await supabase.from("orders").select("id, metadata").eq("id", orderId).maybeSingle();
  if (error) {
    return new NextResponse(error.message, { status: 500 });
  }
  if (!order) {
    return new NextResponse("ORDER_NOT_FOUND", { status: 404 });
  }

  const metadata = ((order as { metadata?: Record<string, unknown> | null }).metadata ?? {}) as Record<string, unknown>;
  const ecpayV2 = getNestedRecord(metadata, ["logistics", "ecpay_v2"]);
  const queryResult = getNestedRecord(ecpayV2, ["query_result"]);
  const createResult = getNestedRecord(ecpayV2, ["create_result"]);
  const tempSelection = getNestedRecord(ecpayV2, ["temp_selection"]);
  const subtype = String(
    tempSelection?.LogisticsSubType ??
      queryResult?.LogisticsSubType ??
      createResult?.LogisticsSubType ??
      "",
  ).toUpperCase();

  const allPayLogisticsId = String(
    queryResult?.AllPayLogisticsID ??
      queryResult?.LogisticsID ??
      createResult?.AllPayLogisticsID ??
      createResult?.LogisticsID ??
      "",
  );
  const rawCvsPaymentNo = String(queryResult?.CVSPaymentNo ?? "");
  const rawCvsValidationNo = String(queryResult?.CVSValidationNo ?? "");
  const compactCvsPaymentNo = rawCvsPaymentNo.replace(/\s+/g, "");
  const cvsPaymentNo =
    subtype === "UNIMARTC2C" && compactCvsPaymentNo.length > 8
      ? compactCvsPaymentNo.slice(0, 8)
      : compactCvsPaymentNo;
  const cvsValidationNo =
    rawCvsValidationNo.replace(/\s+/g, "") ||
    (subtype === "UNIMARTC2C" && compactCvsPaymentNo.length > 8
      ? compactCvsPaymentNo.slice(-4)
      : "");

  if (!subtype || !allPayLogisticsId || !cvsPaymentNo) {
    return new NextResponse("ECPAY_PRINT_DATA_INCOMPLETE", { status: 400 });
  }

  const config = getEcpayLogisticsConfig();
  const action = pickPrintAction(subtype, config);
  const rawFields: Record<string, string> = {
    MerchantID: config.merchantId,
    AllPayLogisticsID: allPayLogisticsId,
    CVSPaymentNo: cvsPaymentNo,
    PrintMode: "1",
  };
  if (subtype === "UNIMARTC2C") {
    if (!cvsValidationNo) {
      return new NextResponse("ECPAY_PRINT_VALIDATION_NO_REQUIRED", { status: 400 });
    }
    rawFields.CVSValidationNo = cvsValidationNo;
  }
  // Drop empty keys before MAC *and* before POST so the submitted body matches
  // `generateEcpayLogisticsCheckMacValue` (same as query/create in `logistics/providers.ts`).
  const params = compactEcpayLogisticsParams(rawFields);
  const fields = {
    ...params,
    CheckMacValue: generateEcpayLogisticsCheckMacValue(params),
  };
  const debug = buildEcpayLogisticsDebug(params);

  console.info("[ecpay][logistics][print] payload", {
    at: new Date().toISOString(),
    orderId,
    subtype,
    fields,
    sortedQuery: debug.sortedQuery,
    encoded: debug.encoded,
  });

  return new NextResponse(buildAutoSubmitHtml(action, fields), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
