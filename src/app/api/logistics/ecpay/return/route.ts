import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { decryptEcpayLogisticsData, verifyEcpayLogisticsCheckMacValue } from "@/lib/ecpay-logistics";

function parsePayload(text: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(text)) as Record<string, string>;
}

type LegacyCallback = {
  kind: "legacy";
  payload: Record<string, string>;
  acknowledge: () => Response;
};

type V2Callback = {
  kind: "v2";
  payload: Record<string, unknown>;
  acknowledge: () => Response;
};

async function parseCallback(req: Request): Promise<LegacyCallback | V2Callback> {
  const contentType = req.headers.get("content-type") ?? "";
  const text = await req.text();

  if (contentType.includes("application/json") || text.trim().startsWith("{")) {
    const envelope = JSON.parse(text) as {
      MerchantID?: string | number;
      RpHeader?: unknown;
      TransCode?: number | string;
      TransMsg?: string;
      Data?: string;
    };

    let payload = (envelope.Data
      ? decryptEcpayLogisticsData<Record<string, unknown>>(envelope.Data)
      : {}) as Record<string, unknown>;

    const nestedData = typeof payload.Data === "string" ? payload.Data : null;
    const hasTradeNo = typeof payload.MerchantTradeNo === "string" && payload.MerchantTradeNo.trim() !== "";

    if (!hasTradeNo && nestedData) {
      try {
        payload = decryptEcpayLogisticsData<Record<string, unknown>>(nestedData);
      } catch {
        // Keep the first-level payload if the nested value is not an encrypted blob.
      }
    }

    return {
      kind: "v2",
      payload,
      acknowledge: () =>
        new Response(JSON.stringify({ TransCode: 1, TransMsg: "Success" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    };
  }

  return {
    kind: "legacy",
    payload: parsePayload(text),
    acknowledge: () =>
      new Response("1|OK", { status: 200, headers: { "Content-Type": "text/plain" } }),
  };
}

async function findOrderByLogisticsMerchantTradeNo(merchantTradeNo: string) {
  const supabase = createServiceRoleClient();

  const legacyResult = await supabase
    .from("orders")
    .select("id, metadata, shipped_at, delivered_at")
    .contains("metadata", { logistics: { ecpay: { merchant_trade_no: merchantTradeNo } } })
    .limit(1);

  if (legacyResult.error) {
    console.warn("[ecpay][logistics][return] legacy metadata lookup failed", {
      at: new Date().toISOString(),
      merchantTradeNo,
      error: legacyResult.error.message,
    });
  }

  if (legacyResult.data?.[0]) {
    return { order: legacyResult.data[0] as { id: string; metadata?: Record<string, unknown> | null; shipped_at?: string | null; delivered_at?: string | null }, error: null };
  }

  const v2Result = await supabase
    .from("orders")
    .select("id, metadata, shipped_at, delivered_at")
    .contains("metadata", { logistics: { ecpay_v2: { merchant_trade_no: merchantTradeNo } } })
    .limit(1);

  if (v2Result.error) {
    return { order: null, error: v2Result.error };
  }

  return {
    order: (v2Result.data?.[0] as { id: string; metadata?: Record<string, unknown> | null; shipped_at?: string | null; delivered_at?: string | null } | undefined) ?? null,
    error: null,
  };
}

export async function POST(req: Request) {
  const callback = await parseCallback(req);
  const payload =
    callback.kind === "legacy"
      ? callback.payload
      : Object.fromEntries(
          Object.entries(callback.payload).map(([key, value]) => [key, value == null ? "" : String(value)]),
        );

  console.info("[ecpay][logistics][return] received", {
    at: new Date().toISOString(),
    merchantTradeNo: payload.MerchantTradeNo,
    rtnCode: payload.RtnCode,
    rtnMsg: payload.RtnMsg,
    logisticsId: payload.AllPayLogisticsID || payload.LogisticsID,
  });

  if (callback.kind === "legacy" && !verifyEcpayLogisticsCheckMacValue(payload)) {
    console.warn("[ecpay][logistics][return] checkmac mismatch", {
      at: new Date().toISOString(),
      merchantTradeNo: payload.MerchantTradeNo,
      payload,
    });
    return new Response("0|CheckMacValue Error", { status: 400, headers: { "Content-Type": "text/plain" } });
  }

  const merchantTradeNo = payload.MerchantTradeNo?.trim();
  if (!merchantTradeNo) {
    console.warn("[ecpay][logistics][return] unknown merchant trade no", {
      at: new Date().toISOString(),
      merchantTradeNo,
    });
    return callback.acknowledge();
  }

  const { order, error } = await findOrderByLogisticsMerchantTradeNo(merchantTradeNo);

  if (error) {
    console.error("[ecpay][logistics][return] query failed", {
      at: new Date().toISOString(),
      merchantTradeNo,
      error: error.message,
    });
    return callback.acknowledge();
  }

  if (!order) {
    console.warn("[ecpay][logistics][return] order not found", {
      at: new Date().toISOString(),
      merchantTradeNo,
    });
    return callback.acknowledge();
  }

  const supabase = createServiceRoleClient();

  const now = new Date().toISOString();
  const logisticsMeta = {
    ...(((order.metadata as Record<string, unknown> | null) ?? {}).logistics as Record<string, unknown> | undefined),
    ...(callback.kind === "legacy"
      ? {
          ecpay: {
            ...((((((order.metadata as Record<string, unknown> | null) ?? {}).logistics as Record<string, unknown> | undefined)?.ecpay as Record<string, unknown> | undefined) ?? {})),
            last_callback: payload,
            last_callback_at: now,
          },
        }
      : {
          ecpay_v2: {
            ...((((((order.metadata as Record<string, unknown> | null) ?? {}).logistics as Record<string, unknown> | undefined)?.ecpay_v2 as Record<string, unknown> | undefined) ?? {})),
            last_server_callback: callback.payload,
            last_server_callback_at: now,
          },
        }),
  };

  const rtnCode = payload.RtnCode ?? "";
  const update: Record<string, unknown> = {
    tracking_number: payload.ShipmentNo || payload.CVSPaymentNo || null,
    shipment_no: payload.ShipmentNo || null,
    updated_at: now,
    metadata: {
      ...((order.metadata as Record<string, unknown> | null) ?? {}),
      logistics: logisticsMeta,
    },
  };

  if ((rtnCode === "2030" || rtnCode === "3024") && !order.shipped_at) {
    update.shipped_at = now;
    update.fulfillment_status = "shipped";
    update.order_status = "completed";
    update.status = "fulfilled";
  } else if (rtnCode === "2067" || rtnCode === "3022") {
    update.delivered_at = now;
    update.fulfillment_status = "delivered";
    update.order_status = "completed";
  } else if (rtnCode === "2074" || rtnCode === "3020") {
    update.returned_at = now;
    update.fulfillment_status = "returned";
  }

  const { error: updateError } = await supabase.from("orders").update(update).eq("id", order.id);
  if (updateError) {
    console.error("[ecpay][logistics][return] update failed", {
      at: new Date().toISOString(),
      orderId: order.id,
      error: updateError.message,
    });
  } else {
    console.info("[ecpay][logistics][return] acknowledged", {
      at: new Date().toISOString(),
      orderId: order.id,
      rtnCode,
    });
  }

  return callback.acknowledge();
}
