"use client";

import type { AdminOrderRow } from "@/types/admin";
import { useMemo, useState } from "react";

const STORE_OPTIONS = {
  unimart_c2c: {
    label: "7-ELEVEN C2C",
    storeId: "131386",
    storeName: "7-ELEVEN 測試門市",
    storeAddress: "綠界測試門市（7-ELEVEN）",
  },
  fami_c2c: {
    label: "全家 C2C",
    storeId: "006598",
    storeName: "全家測試門市",
    storeAddress: "綠界測試門市（全家）",
  },
  okmart_c2c: {
    label: "OK C2C",
    storeId: "1328",
    storeName: "OK 測試門市",
    storeAddress: "綠界測試門市（OK）",
  },
} as const;

type MethodKey = keyof typeof STORE_OPTIONS;

export function TestEcpayLogisticsCard({ rows }: { rows: AdminOrderRow[] }) {
  const [selectedOrderId, setSelectedOrderId] = useState(rows[0]?.id ?? "");
  const [method, setMethod] = useState<MethodKey>("unimart_c2c");
  const [goodsAmount, setGoodsAmount] = useState("1000");
  const selected = useMemo(
    () => rows.find((row) => row.id === selectedOrderId) ?? null,
    [rows, selectedOrderId],
  );
  const selectionHref = selectedOrderId
    ? `/api/admin/logistics/ecpay/selection?orderId=${encodeURIComponent(selectedOrderId)}&method=${encodeURIComponent(method.replace("_", "").toUpperCase())}&goodsAmount=${encodeURIComponent(goodsAmount || "1000")}`
    : "#";

  return (
    <div className="max-w-3xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-zinc-900">綠界超商物流測試</h2>
      <p className="mt-1 text-sm leading-7 text-zinc-500">
        先用官方測試門市建立超商 C2C
        物流單，驗證建單與查詢流程。這一版只測建單，不會直接改寫訂單為已出貨。
      </p>

      <label className="mt-5 block text-xs font-medium text-zinc-600">
        選擇訂單
        <select
          value={selectedOrderId}
          onChange={(e) => setSelectedOrderId(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900">
          {rows.map((row) => (
            <option key={row.id} value={row.id}>
              {row.id.slice(0, 8)}… / {row.user_display}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-4 block text-xs font-medium text-zinc-600">
        超商類型
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as MethodKey)}
          className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900">
          {Object.entries(STORE_OPTIONS).map(([key, option]) => (
            <option key={key} value={key}>
              {option.label} / {option.storeId}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-4 block text-xs font-medium text-zinc-600">
        測試商品金額
        <input
          value={goodsAmount}
          onChange={(e) => setGoodsAmount(e.target.value)}
          className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
          placeholder="例如 1000"
        />
      </label>

      {selected ? (
        <div className="mt-4 rounded-xl bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
          <p>
            目前測試訂單：
            <span className="font-mono text-xs">{selected.id}</span>
          </p>
          <p className="mt-1">
            測試門市：{STORE_OPTIONS[method].storeName}（
            {STORE_OPTIONS[method].storeId}）
          </p>
          <p className="mt-1">送單金額：{goodsAmount || "1000"} 元</p>
        </div>
      ) : null}

      <p className="mt-3 text-xs leading-6 text-zinc-500">
        這版會先開啟綠界 v2
        物流選擇頁，選完門市後，伺服器會自動接著建立正式物流單並回寫訂單。C2C
        測試請先確認 `.env` 已設定 `ECPAY_LOGISTICS_SENDER_CELLPHONE /
        SENDER_ZIP_CODE / SENDER_ADDRESS`。
      </p>

      <div className="mt-5">
        <a
          href={selectionHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 ${!selectedOrderId ? "pointer-events-none opacity-50" : ""}`}>
          開啟綠界物流選擇頁
        </a>
      </div>
    </div>
  );
}
