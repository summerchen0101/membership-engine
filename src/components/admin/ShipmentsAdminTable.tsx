"use client";

import { AdminListToolbar } from "@/components/admin/AdminListToolbar";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminTable, AdminTd, AdminTh } from "@/components/admin/AdminTable";
import { fulfillmentStatusLabel } from "@/lib/admin-ui-labels";
import { formatMoney } from "@/lib/format-money";
import type { AdminShipmentRow } from "@/types/admin";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Props = { initialRows: AdminShipmentRow[] };

const fieldClass =
  "mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900";

export function ShipmentsAdminTable({ initialRows }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [shipOrderId, setShipOrderId] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState("");
  const [carrierDraft, setCarrierDraft] = useState<"manual" | "hct" | "ecpay_cvs">("manual");
  const [methodDraft, setMethodDraft] = useState("home_delivery");
  const [weightDraft, setWeightDraft] = useState("1");
  const [cvsStoreIdDraft, setCvsStoreIdDraft] = useState("131386");
  const [cvsStoreNameDraft, setCvsStoreNameDraft] = useState("7-ELEVEN 測試門市");
  const [cvsStoreAddressDraft, setCvsStoreAddressDraft] = useState("綠界測試門市（7-ELEVEN）");

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.user_display.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.tracking_number ?? "").toLowerCase().includes(q),
    );
  }, [rows, search]);

  const shipRow = shipOrderId ? rows.find((r) => r.id === shipOrderId) ?? null : null;

  useEffect(() => {
    if (shipRow) {
      setTrackingDraft(shipRow.tracking_number ?? "");
      setCarrierDraft((shipRow.shipping_carrier as "manual" | "hct" | "ecpay_cvs" | null) ?? "manual");
      setMethodDraft(shipRow.shipping_method ?? "home_delivery");
      setWeightDraft("1");
      setCvsStoreIdDraft(shipRow.shipment_no ? shipRow.tracking_number ?? "131386" : "131386");
      setCvsStoreNameDraft("7-ELEVEN 測試門市");
      setCvsStoreAddressDraft("綠界測試門市（7-ELEVEN）");
    }
  }, [shipRow]);

  useEffect(() => {
    if (carrierDraft === "ecpay_cvs" && !/(unimart|fami)_b2c/.test(methodDraft)) {
      setMethodDraft("unimart_b2c");
    }
    if (carrierDraft !== "ecpay_cvs" && /(unimart|fami)_b2c/.test(methodDraft)) {
      setMethodDraft("home_delivery");
    }
  }, [carrierDraft, methodDraft]);

  return (
    <div className="space-y-4">
      {message ? <p className="text-sm text-red-600">{message}</p> : null}

      <AdminListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜尋訂單編號、會員或追蹤碼…"
      />

      <AdminTable>
        <thead>
          <tr>
            <AdminTh>訂單</AdminTh>
            <AdminTh>會員</AdminTh>
            <AdminTh>金額</AdminTh>
            <AdminTh>狀態</AdminTh>
            <AdminTh>操作</AdminTh>
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr>
              <AdminTd colSpan={5} className="text-zinc-500">
                {rows.length === 0 ? "目前沒有待出貨訂單" : "沒有符合搜尋的項目"}
              </AdminTd>
            </tr>
          ) : (
            filtered.map((r) => (
              <tr key={r.id}>
                <AdminTd>
                  <Link href={`/admin/orders/${r.id}`} className="font-mono text-xs text-violet-600 hover:underline">
                    {r.id.slice(0, 8)}…
                  </Link>
                </AdminTd>
                <AdminTd>{r.user_display}</AdminTd>
                <AdminTd>{formatMoney(r.total_cents, r.currency)}</AdminTd>
                <AdminTd>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                    {fulfillmentStatusLabel(r.fulfillment_status)}
                  </span>
                </AdminTd>
                <AdminTd>
                  <button
                    type="button"
                    onClick={() => {
                      setMessage(null);
                      setShipOrderId(r.id);
                    }}
                    className="whitespace-nowrap rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                  >
                    填寫出貨
                  </button>
                </AdminTd>
              </tr>
            ))
          )}
        </tbody>
      </AdminTable>

      <AdminModal
        open={shipRow != null}
        title="標記已出貨"
        onClose={() => setShipOrderId(null)}
      >
        {shipRow ? (
          <ShipmentConfirmForm
            orderId={shipRow.id}
            userLabel={shipRow.user_display}
            tracking={trackingDraft}
            carrier={carrierDraft}
            shippingMethod={methodDraft}
            weightKg={weightDraft}
            cvsStoreId={cvsStoreIdDraft}
            cvsStoreName={cvsStoreNameDraft}
            cvsStoreAddress={cvsStoreAddressDraft}
            onTrackingChange={setTrackingDraft}
            onCarrierChange={setCarrierDraft}
            onShippingMethodChange={setMethodDraft}
            onWeightKgChange={setWeightDraft}
            onCvsStoreIdChange={setCvsStoreIdDraft}
            onCvsStoreNameChange={setCvsStoreNameDraft}
            onCvsStoreAddressChange={setCvsStoreAddressDraft}
            onCancel={() => setShipOrderId(null)}
            onSuccess={() => {
              setRows((prev) => prev.filter((x) => x.id !== shipRow.id));
              setShipOrderId(null);
              router.refresh();
            }}
            onError={setMessage}
          />
        ) : null}
      </AdminModal>
    </div>
  );
}

function ShipmentConfirmForm({
  orderId,
  userLabel,
  tracking,
  carrier,
  shippingMethod,
  weightKg,
  cvsStoreId,
  cvsStoreName,
  cvsStoreAddress,
  onTrackingChange,
  onCarrierChange,
  onShippingMethodChange,
  onWeightKgChange,
  onCvsStoreIdChange,
  onCvsStoreNameChange,
  onCvsStoreAddressChange,
  onCancel,
  onSuccess,
  onError,
}: {
  orderId: string;
  userLabel: string;
  tracking: string;
  carrier: "manual" | "hct" | "ecpay_cvs";
  shippingMethod: string;
  weightKg: string;
  cvsStoreId: string;
  cvsStoreName: string;
  cvsStoreAddress: string;
  onTrackingChange: (v: string) => void;
  onCarrierChange: (v: "manual" | "hct" | "ecpay_cvs") => void;
  onShippingMethodChange: (v: string) => void;
  onWeightKgChange: (v: string) => void;
  onCvsStoreIdChange: (v: string) => void;
  onCvsStoreNameChange: (v: string) => void;
  onCvsStoreAddressChange: (v: string) => void;
  onCancel: () => void;
  onSuccess: () => void;
  onError: (msg: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    onError(null);
    try {
      const res = await fetch(`/api/admin/shipments/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tracking_number: tracking,
          shipping_carrier: carrier,
          shipping_method: shippingMethod,
          weight_kg: carrier === "hct" ? Number(weightKg) || 1 : undefined,
          cvs_store_id: carrier === "ecpay_cvs" ? cvsStoreId : undefined,
          cvs_store_name: carrier === "ecpay_cvs" ? cvsStoreName : undefined,
          cvs_store_address: carrier === "ecpay_cvs" ? cvsStoreAddress : undefined,
          mark_shipped: carrier === "ecpay_cvs" ? false : true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(data.error ?? "更新失敗");
        return;
      }
      onSuccess();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        訂單 <span className="font-mono text-xs">{orderId.slice(0, 8)}…</span> · {userLabel}
      </p>
      <label className="block text-xs font-medium text-zinc-600">
        物流商
        <select
          value={carrier}
          onChange={(e) => onCarrierChange(e.target.value as "manual" | "hct" | "ecpay_cvs")}
          disabled={busy}
          className={fieldClass}
        >
          <option value="manual">手動出貨</option>
          <option value="hct">新竹物流 HCT</option>
          <option value="ecpay_cvs">綠界超商物流</option>
        </select>
      </label>
      {carrier !== "ecpay_cvs" ? (
        <label className="block text-xs font-medium text-zinc-600">
          配送方式
          <input
            value={shippingMethod}
            onChange={(e) => onShippingMethodChange(e.target.value)}
            disabled={busy}
            className={fieldClass}
            placeholder="例如 home_delivery"
          />
        </label>
      ) : null}
      {carrier === "hct" ? (
        <label className="block text-xs font-medium text-zinc-600">
          重量（公斤）
          <input
            value={weightKg}
            onChange={(e) => onWeightKgChange(e.target.value)}
            disabled={busy}
            className={fieldClass}
            placeholder="例如 1"
          />
        </label>
      ) : null}
      {carrier === "ecpay_cvs" ? (
        <>
          <label className="block text-xs font-medium text-zinc-600">
            超商方式
            <select
              value={shippingMethod}
              onChange={(e) => onShippingMethodChange(e.target.value)}
              disabled={busy}
              className={fieldClass}
            >
              <option value="unimart_b2c">7-ELEVEN B2C</option>
              <option value="fami_b2c">全家 B2C</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-zinc-600">
            門市代碼
            <input
              value={cvsStoreId}
              onChange={(e) => onCvsStoreIdChange(e.target.value)}
              disabled={busy}
              className={fieldClass}
            />
          </label>
          <label className="block text-xs font-medium text-zinc-600">
            門市名稱
            <input
              value={cvsStoreName}
              onChange={(e) => onCvsStoreNameChange(e.target.value)}
              disabled={busy}
              className={fieldClass}
            />
          </label>
          <label className="block text-xs font-medium text-zinc-600">
            門市地址
            <input
              value={cvsStoreAddress}
              onChange={(e) => onCvsStoreAddressChange(e.target.value)}
              disabled={busy}
              className={fieldClass}
            />
          </label>
        </>
      ) : null}
      <label className="block text-xs font-medium text-zinc-600">
        物流追蹤號碼
        <input
          value={tracking}
          onChange={(e) => onTrackingChange(e.target.value)}
          disabled={busy}
          className={fieldClass}
          placeholder={carrier === "manual" ? "請輸入貨運單號" : "可留空，由物流商配號"}
        />
      </label>
      {carrier === "ecpay_cvs" ? (
        <p className="text-xs leading-6 text-amber-700">
          這一步會先建立綠界超商物流單與門市資訊，不會直接標記成已出貨；等包裹實際交寄後，再由物流回傳貨態或後台手動確認。
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 border-t border-zinc-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          取消
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit()}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {busy ? "處理中…" : carrier === "ecpay_cvs" ? "建立物流單" : "確認已出貨"}
        </button>
      </div>
    </div>
  );
}
