import { formatMoney } from "@/lib/format-money";
import { formatDateTime } from "@/lib/date-display";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { deriveShippingProfile, effectiveLogisticsSnapshotFromOrder } from "@/lib/shipping-profile";
import {
  ecpayLogisticsLabelFromSubType,
  normalizeEcpayLogisticsSubType,
} from "@/lib/ecpay-logistics-codes";
import type { Order, OrderLineSnapshot } from "@/types/database";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function orderLinesToText(lines: OrderLineSnapshot[], currency: string): string {
  return lines
    .map((line) => `- ${line.name} x ${line.quantity} / ${formatMoney(line.line_total_cents, currency)}`)
    .join("\n");
}

function orderLinesToHtml(lines: OrderLineSnapshot[], currency: string): string {
  return lines
    .map(
      (line) =>
        `
          <tr>
            <td style="padding:12px 0;border-bottom:1px solid #ece7df;">
              <div style="font-size:14px;font-weight:600;color:#1f2937;">${escapeHtml(line.name)}</div>
              <div style="margin-top:4px;font-size:12px;color:#8a8175;">數量 ${line.quantity}</div>
            </td>
            <td style="padding:12px 0;border-bottom:1px solid #ece7df;text-align:right;font-size:14px;font-weight:700;color:#1f2937;">
              ${escapeHtml(formatMoney(line.line_total_cents, currency))}
            </td>
          </tr>
        `,
    )
    .join("");
}

async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    throw new Error("RESEND_API_KEY or EMAIL_FROM missing");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
      html: input.html,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`EMAIL_SEND_FAILED ${res.status} ${body}`.trim());
  }
}

function buildOrderCreatedEmail(input: {
  displayName: string;
  orderId: string;
  total: string;
  createdAt: string;
  linesText: string;
  linesHtml: string;
  shippingText?: string | null;
  shippingHtml?: string | null;
  subscriberName?: string | null;
  subscriberPhone?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
}): { subject: string; text: string; html: string } {
  const orderCode = input.orderId.slice(0, 8).toUpperCase();
  const subject = `Nuts & Co. 訂購確認 #${orderCode}`;
  const shippingLines = input.shippingText
    ? ["", "【配送與收件】", ...input.shippingText.split("\n").filter(Boolean)]
    : [];
  const subscriberLines = [
    input.subscriberName ? `訂閱人姓名：${input.subscriberName}` : "",
    input.subscriberPhone ? `訂閱人電話：${input.subscriberPhone}` : "",
  ].filter(Boolean);
  const text = [
    `${input.displayName} 您好，`,
    "",
    "我們已收到你的訂購，明細如下：",
    `訂單編號：${orderCode}`,
    `建立時間：${input.createdAt}`,
    `總金額：${input.total}`,
    ...shippingLines,
    ...(subscriberLines.length ? ["", "【訂閱人】", ...subscriberLines] : []),
    "",
    input.linesText,
    "",
    "每月訂購成立前，我們都會再寄出通知。",
    "可隨時停止，不綁約。",
    "",
    "Nuts & Co.",
  ].join("\n");

  const html = `
    <div style="margin:0;padding:32px 16px;background:#f4efe8;">
      <div style="max-width:640px;margin:0 auto;font-family:'Helvetica Neue',Arial,'Noto Sans TC',sans-serif;color:#18181b;line-height:1.7;">
        <div style="padding:0 4px 18px;">
          <div style="font-size:13px;letter-spacing:0.28em;font-weight:700;color:#6d5ce8;">NUTS & CO.</div>
          <div style="margin-top:10px;font-size:30px;line-height:1.2;font-weight:800;color:#18181b;">訂閱成功，第一期訂單已建立</div>
          <div style="margin-top:10px;font-size:15px;color:#5f5a54;">${escapeHtml(input.displayName)} 您好，我們已收到你的訂購，以下是本次明細。</div>
        </div>

        <div style="background:#ffffff;border:1px solid #ece7df;border-radius:24px;overflow:hidden;box-shadow:0 12px 32px rgba(51,36,21,0.06);">
          <div style="padding:24px;background:linear-gradient(135deg,#f7f3ff 0%,#fffdfb 55%,#f8f3ec 100%);border-bottom:1px solid #eee7db;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
              <tr>
                <td style="vertical-align:top;padding:0 0 16px;">
                  <div style="font-size:12px;letter-spacing:0.18em;font-weight:700;color:#8a8175;">ORDER</div>
                  <div style="margin-top:6px;font-size:20px;font-weight:800;color:#1f2937;">#${escapeHtml(orderCode)}</div>
                </td>
                <td style="vertical-align:top;padding:0 0 16px;text-align:right;">
                  <div style="font-size:12px;letter-spacing:0.18em;font-weight:700;color:#8a8175;">建立時間</div>
                  <div style="margin-top:6px;font-size:15px;font-weight:600;color:#1f2937;">${escapeHtml(input.createdAt)}</div>
                </td>
              </tr>
            </table>

            <div style="display:inline-block;margin-top:4px;padding:14px 18px;border-radius:20px;background:#efe9ff;">
              <div style="font-size:12px;color:#7568c7;">本次總金額</div>
              <div style="margin-top:4px;font-size:30px;line-height:1;font-weight:800;color:#6d5ce8;">${escapeHtml(input.total)}</div>
            </div>
          </div>

          <div style="padding:24px;">
            <div style="font-size:12px;letter-spacing:0.18em;font-weight:700;color:#8a8175;">ITEMS</div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;border-collapse:collapse;">
              ${input.linesHtml}
            </table>

            ${input.shippingHtml ? `
            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#f0faf5;border:1px solid #d4eddf;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#4a7a5c;">SHIPPING</div>
              ${input.shippingHtml}
            </div>` : ""}

            ${(input.subscriberName || input.subscriberPhone) ? `
            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#f5f3ff;border:1px solid #ddd6fe;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#6351dc;">訂閱人</div>
              ${input.subscriberName ? `<p style="margin:10px 0 0;font-size:13px;color:#5f5a54;">姓名：${escapeHtml(input.subscriberName)}</p>` : ""}
              ${input.subscriberPhone ? `<p style="margin:4px 0 0;font-size:13px;color:#5f5a54;">電話：${escapeHtml(input.subscriberPhone)}</p>` : ""}
            </div>` : ""}
            ${!input.shippingHtml && (input.recipientName || input.recipientPhone) ? `
            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#faf7f2;border:1px solid #eee7db;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#8a8175;">收件人（僅配送資料尚未寫入時顯示）</div>
              ${input.recipientName ? `<p style="margin:10px 0 0;font-size:13px;color:#5f5a54;">姓名：${escapeHtml(input.recipientName)}</p>` : ""}
              ${input.recipientPhone ? `<p style="margin:4px 0 0;font-size:13px;color:#5f5a54;">電話：${escapeHtml(input.recipientPhone)}</p>` : ""}
            </div>` : ""}

            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#faf7f2;border:1px solid #eee7db;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#8a8175;">REMINDER</div>
              <p style="margin:10px 0 0;font-size:14px;color:#5f5a54;">每月訂購成立前，我們都會再寄出通知，讓你再次確認本期內容。</p>
              <p style="margin:6px 0 0;font-size:14px;color:#5f5a54;">可隨時停止，不綁約，維持你最舒服的節奏。</p>
            </div>
          </div>
        </div>

        <div style="padding:18px 6px 0;font-size:12px;color:#8a8175;">
          <div>Nuts & Co. 堅果之間</div>
          <div style="margin-top:4px;">這封信由系統自動寄出，如有問題歡迎直接回覆與我們聯繫。</div>
        </div>
      </div>
    </div>
  `;

  return { subject, text, html };
}

function buildOrderPendingPaymentEmail(input: {
  displayName: string;
  orderId: string;
  total: string;
  createdAt: string;
  linesText: string;
  linesHtml: string;
  shippingText?: string | null;
  shippingHtml?: string | null;
  subscriberName?: string | null;
  subscriberPhone?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  paymentInfoText?: string | null;
  paymentInfoHtml?: string | null;
}): { subject: string; text: string; html: string } {
  const orderCode = input.orderId.slice(0, 8).toUpperCase();
  const subject = `Nuts & Co. 訂單待繳費 #${orderCode}`;
  const shippingLines = input.shippingText
    ? ["", "【配送與收件】", ...input.shippingText.split("\n").filter(Boolean)]
    : [];
  const subscriberLines = [
    input.subscriberName ? `訂閱人姓名：${input.subscriberName}` : "",
    input.subscriberPhone ? `訂閱人電話：${input.subscriberPhone}` : "",
  ].filter(Boolean);
  const text = [
    `${input.displayName} 您好，`,
    "",
    "您已於綠界選擇 ATM、超商代碼等非立即付款方式並完成取號。",
    "請於截止時間前完成繳費；待實際入帳成功後，本訂單始視為正式成立，我們將再寄發訂單確認通知。",
    "",
    `訂單編號：${orderCode}`,
    `建立時間：${input.createdAt}`,
    `應付總額：${input.total}`,
    ...(input.paymentInfoText ? ["", "【付款資訊】", input.paymentInfoText] : []),
    ...shippingLines,
    ...(subscriberLines.length ? ["", "【訂閱人】", ...subscriberLines] : []),
    "",
    "【明細】",
    input.linesText,
    "",
    "入帳時間依銀行／超商通路而定，可能為數分鐘至數個工作天。",
    "",
    "Nuts & Co.",
  ].join("\n");

  const html = `
    <div style="margin:0;padding:32px 16px;background:#f4efe8;">
      <div style="max-width:640px;margin:0 auto;font-family:'Helvetica Neue',Arial,'Noto Sans TC',sans-serif;color:#18181b;line-height:1.7;">
        <div style="padding:0 4px 18px;">
          <div style="font-size:13px;letter-spacing:0.28em;font-weight:700;color:#b45309;">NUTS & CO.</div>
          <div style="margin-top:10px;font-size:28px;line-height:1.2;font-weight:800;color:#18181b;">訂單待繳費，入帳後即成立</div>
          <div style="margin-top:10px;font-size:15px;color:#5f5a54;">${escapeHtml(input.displayName)} 您好，您已於綠界完成非立即付款取號。請於期限內繳費；<strong style="color:#1f2937;">待款項實際入帳後，本訂單始視為正式成立</strong>，我們將再寄發訂單確認信。</div>
        </div>

        <div style="background:#ffffff;border:1px solid #fde68a;border-radius:24px;overflow:hidden;box-shadow:0 12px 32px rgba(51,36,21,0.06);">
          <div style="padding:24px;background:linear-gradient(135deg,#fffbeb 0%,#fffdfb 55%,#f8f3ec 100%);border-bottom:1px solid #fde68a;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
              <tr>
                <td style="vertical-align:top;padding:0 0 16px;">
                  <div style="font-size:12px;letter-spacing:0.18em;font-weight:700;color:#92400e;">ORDER</div>
                  <div style="margin-top:6px;font-size:20px;font-weight:800;color:#1f2937;">#${escapeHtml(orderCode)}</div>
                </td>
                <td style="vertical-align:top;padding:0 0 16px;text-align:right;">
                  <div style="font-size:12px;letter-spacing:0.18em;font-weight:700;color:#92400e;">建立時間</div>
                  <div style="margin-top:6px;font-size:15px;font-weight:600;color:#1f2937;">${escapeHtml(input.createdAt)}</div>
                </td>
              </tr>
            </table>

            <div style="display:inline-block;margin-top:4px;padding:14px 18px;border-radius:20px;background:#fef3c7;border:1px solid #fcd34d;">
              <div style="font-size:12px;color:#92400e;">應付總額（待入帳）</div>
              <div style="margin-top:4px;font-size:30px;line-height:1;font-weight:800;color:#b45309;">${escapeHtml(input.total)}</div>
            </div>
            ${input.paymentInfoHtml ? `
            <div style="margin-top:14px;padding:14px 16px;border-radius:16px;background:#fff7ed;border:1px solid #fed7aa;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#9a3412;">PAYMENT INFO</div>
              ${input.paymentInfoHtml}
            </div>` : ""}
          </div>

          <div style="padding:24px;">
            <div style="font-size:12px;letter-spacing:0.18em;font-weight:700;color:#8a8175;">ITEMS</div>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;border-collapse:collapse;">
              ${input.linesHtml}
            </table>

            ${input.shippingHtml ? `
            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#f0faf5;border:1px solid #d4eddf;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#4a7a5c;">SHIPPING</div>
              ${input.shippingHtml}
            </div>` : ""}

            ${(input.subscriberName || input.subscriberPhone) ? `
            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#f5f3ff;border:1px solid #ddd6fe;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#6351dc;">訂閱人</div>
              ${input.subscriberName ? `<p style="margin:10px 0 0;font-size:13px;color:#5f5a54;">姓名：${escapeHtml(input.subscriberName)}</p>` : ""}
              ${input.subscriberPhone ? `<p style="margin:4px 0 0;font-size:13px;color:#5f5a54;">電話：${escapeHtml(input.subscriberPhone)}</p>` : ""}
            </div>` : ""}
            ${!input.shippingHtml && (input.recipientName || input.recipientPhone) ? `
            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#faf7f2;border:1px solid #eee7db;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#8a8175;">收件人</div>
              ${input.recipientName ? `<p style="margin:10px 0 0;font-size:13px;color:#5f5a54;">姓名：${escapeHtml(input.recipientName)}</p>` : ""}
              ${input.recipientPhone ? `<p style="margin:4px 0 0;font-size:13px;color:#5f5a54;">電話：${escapeHtml(input.recipientPhone)}</p>` : ""}
            </div>` : ""}

            <div style="margin-top:22px;padding:18px;border-radius:20px;background:#fffbeb;border:1px solid #fde68a;">
              <div style="font-size:12px;letter-spacing:0.16em;font-weight:700;color:#92400e;">REMINDER</div>
              <p style="margin:10px 0 0;font-size:14px;color:#5f5a54;">入帳完成後，您將收到「訂購確認」通知信。若已繳費仍顯示待入帳，請稍待通路回傳或與我們聯繫。</p>
            </div>
          </div>
        </div>

        <div style="padding:18px 6px 0;font-size:12px;color:#8a8175;">
          <div>Nuts & Co. 堅果之間</div>
          <div style="margin-top:4px;">這封信由系統自動寄出，如有問題歡迎直接回覆與我們聯繫。</div>
        </div>
      </div>
    </div>
  `;

  return { subject, text, html };
}

function firstPresent(payload: Record<string, string>, keys: string[]): string | null {
  for (const k of keys) {
    const v = payload[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

function derivePaymentMethodLabel(payload: Record<string, string>): string | null {
  const explicit = firstPresent(payload, ["PaymentTypeChargeFee", "PaymentType"]);
  if (!explicit) return null;
  const v = explicit.toUpperCase();
  if (v.includes("ATM") || v.includes("VACC")) return "ATM 虛擬帳號";
  if (v.includes("CVS")) return "超商代碼";
  if (v.includes("BARCODE")) return "超商條碼";
  if (v.includes("CREDIT")) return "信用卡";
  return explicit;
}

function buildPendingPaymentInfoSection(
  payload: Record<string, string> | null | undefined,
): { text: string | null; html: string | null } {
  if (!payload) return { text: null, html: null };

  const method = derivePaymentMethodLabel(payload);
  const paymentNo = firstPresent(payload, ["PaymentNo", "CVSPaymentNo", "Barcode1", "Barcode2", "Barcode3"]);
  const atmAccount = firstPresent(payload, ["vAccount", "VirtualAccount", "ATMAccount"]);
  const bankCode = firstPresent(payload, ["BankCode", "ATMBankCode"]);
  const expireAt = firstPresent(payload, ["ExpireDate", "ExpireTime", "ExpireDateTime"]);
  const amount = firstPresent(payload, ["TradeAmt", "PaymentAmount", "Amount"]);

  const rows: Array<[string, string | null]> = [
    ["付款方式", method],
    ["取號號碼", paymentNo],
    ["ATM 虛擬帳號", atmAccount],
    ["銀行代碼", bankCode],
    ["繳費期限", expireAt],
    ["應付金額", amount],
  ];

  const filtered = rows.filter(([, v]) => v && v.trim().length > 0) as Array<[string, string]>;
  if (filtered.length === 0) return { text: null, html: null };

  const text = filtered.map(([k, v]) => `${k}：${v}`).join("\n");
  const html = filtered
    .map(
      ([k, v]) =>
        `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">${escapeHtml(k)}：</span>${escapeHtml(v)}</p>`,
    )
    .join("");
  return { text, html };
}

export async function notifyOrderPendingPaymentEmail(input: {
  userId: string;
  order: Order;
  lines: OrderLineSnapshot[];
  paymentInfoPayload?: Record<string, string> | null;
}): Promise<void> {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    console.warn("[notifications] RESEND_API_KEY or EMAIL_FROM missing; skip pending-payment email");
    return;
  }

  const supabase = createServiceRoleClient();
  const { data: user, error } = await supabase
    .from("users")
    .select("display_name, email")
    .eq("id", input.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);

  const to = user?.email?.trim() || input.order.recipient_email?.trim() || null;
  if (!to) {
    console.warn("[notifications] user email missing; skip pending-payment email", {
      userId: input.userId,
      orderId: input.order.id,
    });
    return;
  }

  const displayName =
    user?.display_name?.trim() || input.order.recipient_name?.trim() || to;
  const shipping = buildShippingInfo(input.order);
  const paymentInfo = buildPendingPaymentInfoSection(input.paymentInfoPayload);
  const subscriberInfo = (input.order.metadata?.subscriber_info as Record<string, string> | undefined) ?? undefined;
  const payload = buildOrderPendingPaymentEmail({
    displayName,
    orderId: input.order.id,
    total: formatMoney(input.order.total_cents, input.order.currency),
    createdAt: formatDateTime(input.order.created_at),
    linesText: orderLinesToText(input.lines, input.order.currency),
    linesHtml: orderLinesToHtml(input.lines, input.order.currency),
    shippingText: shipping?.text ?? null,
    shippingHtml: shipping?.html ?? null,
    subscriberName: subscriberInfo?.name ?? null,
    subscriberPhone: subscriberInfo?.phone ?? null,
    recipientName: input.order.recipient_name ?? null,
    recipientPhone: input.order.recipient_phone ?? null,
    paymentInfoText: paymentInfo.text,
    paymentInfoHtml: paymentInfo.html,
  });

  await sendEmail({ to, ...payload });
  console.info("[notifications] pending-payment order email sent", {
    at: new Date().toISOString(),
    orderId: input.order.id,
    to,
  });
}

export async function sendTestEmail(to: string): Promise<void> {
  const email = to.trim();
  if (!email) throw new Error("TEST_EMAIL_REQUIRED");

  const sentAt = formatDateTime(new Date().toISOString());
  const subject = "Nuts & Co. 測試信件";
  const text = [
    "這是一封測試信，代表目前 Resend 與寄件設定已可正常送出。",
    "",
    `寄送時間：${sentAt}`,
    "",
    "如果你收到這封信，就代表測試成功。",
    "",
    "Nuts & Co.",
  ].join("\n");
  const html = `
    <div style="font-family:Arial,'Noto Sans TC',sans-serif;color:#18181b;line-height:1.7;padding:24px;">
      <p style="margin:0 0 16px;">這是一封測試信，代表目前 Resend 與寄件設定已可正常送出。</p>
      <p style="margin:0 0 16px;"><strong>寄送時間：</strong>${escapeHtml(sentAt)}</p>
      <p style="margin:0;">如果你收到這封信，就代表測試成功。</p>
      <p style="margin:24px 0 0;">Nuts & Co.</p>
    </div>
  `;

  await sendEmail({ to: email, subject, text, html });
}

export async function sendOrderCreatedPreviewEmail(to: string): Promise<void> {
  const email = to.trim();
  if (!email) throw new Error("TEST_EMAIL_REQUIRED");

  const lines: OrderLineSnapshot[] = [
    {
      kind: "subscription_plan",
      name: "活力日常 30包/月",
      sku: "plan-30",
      quantity: 1,
      unit_price_cents: 148000,
      line_total_cents: 148000,
      subscription_plan_id: "preview-plan",
    },
    {
      kind: "addon",
      name: "元氣綜合堅果 42g 夾鏈包",
      sku: "addon-energy",
      quantity: 2,
      unit_price_cents: 8900,
      line_total_cents: 17800,
      product_id: "preview-addon",
    },
  ];
  const payload = buildOrderCreatedEmail({
    displayName: "Ruby",
    orderId: crypto.randomUUID(),
    total: formatMoney(165800, "TWD"),
    createdAt: formatDateTime(new Date().toISOString()),
    linesText: orderLinesToText(lines, "TWD"),
    linesHtml: orderLinesToHtml(lines, "TWD"),
    shippingText: "7-ELEVEN 超商取貨 ／ 門市：大安文化門市（代碼：123456）",
    shippingHtml: `
      <p style="margin:10px 0 0;font-size:14px;color:#2d6a4f;font-weight:700;">7-ELEVEN 超商取貨</p>
      <p style="margin:4px 0 0;font-size:13px;color:#5f5a54;">門市：大安文化門市（代碼：123456）</p>
    `,
  });

  await sendEmail({ to: email, ...payload });
}

function formatCvsShippingLabel(subtypeLabel: string): string {
  const base = subtypeLabel.trim();
  if (!base) return "超商取貨";
  return base.includes("超商取貨") ? base : `${base} 超商取貨`;
}

function buildShippingInfo(order: Order): { text: string; html: string } | null {
  const carrier = order.shipping_carrier ?? "";
  const method = order.shipping_method ?? "";
  const shippingProfile = deriveShippingProfile(order);
  const eff = effectiveLogisticsSnapshotFromOrder(order);

  if (!carrier && !method && !shippingProfile.logisticsType) return null;

  const isHome =
    shippingProfile.logisticsType === "HOME" ||
    method === "home_delivery" ||
    carrier === "tcat" ||
    carrier === "post" ||
    carrier === "ecpay_home";
  const isCvs =
    shippingProfile.logisticsType === "CVS" || carrier === "ecpay_cvs";

  const recipientName = eff.recipient_name?.trim() || order.recipient_name?.trim() || "";
  const recipientPhone = eff.recipient_phone?.trim() || order.recipient_phone?.trim() || "";

  if (isHome) {
    const subtypeLabel = ecpayLogisticsLabelFromSubType(shippingProfile.logisticsSubType);
    const addr = eff.shipping_address?.trim() || order.shipping_address?.trim() || "";
    const textLines = [
      "物流類型：宅配到府",
      `物流子類型：${subtypeLabel === "—" ? "—" : subtypeLabel}`,
      ...(recipientName ? [`收件人：${recipientName}`] : []),
      ...(recipientPhone ? [`電話：${recipientPhone}`] : []),
      ...(addr ? [`地址：${addr}`] : []),
    ];
    const text = textLines.join("\n");
    const html = `
      <p style="margin:10px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">物流類型：</span>宅配到府</p>
      <p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">物流子類型：</span>${escapeHtml(subtypeLabel === "—" ? "—" : subtypeLabel)}</p>
      ${recipientName ? `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">收件人：</span>${escapeHtml(recipientName)}</p>` : ""}
      ${recipientPhone ? `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">電話：</span>${escapeHtml(recipientPhone)}</p>` : ""}
      ${addr ? `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">地址：</span>${escapeHtml(addr)}</p>` : ""}
    `;
    return { text, html };
  }

  if (isCvs) {
    const resolvedSub = shippingProfile.logisticsSubType
      ? shippingProfile.logisticsSubType
      : normalizeEcpayLogisticsSubType(method, "CVS");
    const subtypeLabel = ecpayLogisticsLabelFromSubType(resolvedSub);
    const primaryLabel = formatCvsShippingLabel(subtypeLabel);
    const storeName = eff.cvs_store_name?.trim() || order.cvs_store_name?.trim() || "";
    const storeId = eff.cvs_store_id?.trim() || order.cvs_store_id?.trim() || "";
    const textLines = [
      "物流類型：超商取貨",
      `物流子類型：${subtypeLabel}`,
      ...(recipientName ? [`收件人：${recipientName}`] : []),
      ...(recipientPhone ? [`電話：${recipientPhone}`] : []),
      ...(storeName ? [`門市：${storeName}${storeId ? `（${storeId}）` : ""}`] : []),
    ];
    const text = textLines.join("\n");
    const html = `
      <p style="margin:10px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">物流類型：</span>超商取貨</p>
      <p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">物流子類型：</span>${escapeHtml(primaryLabel)}</p>
      ${recipientName ? `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">收件人：</span>${escapeHtml(recipientName)}</p>` : ""}
      ${recipientPhone ? `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">電話：</span>${escapeHtml(recipientPhone)}</p>` : ""}
      ${storeName ? `<p style="margin:6px 0 0;font-size:13px;color:#5f5a54;"><span style="font-weight:700;color:#1f2937;">門市：</span>${escapeHtml(storeName)}${storeId ? `（${escapeHtml(storeId)}）` : ""}</p>` : ""}
    `;
    return { text, html };
  }

  return null;
}

export async function notifyOrderCreatedEmail(input: {
  userId: string;
  order: Order;
  lines: OrderLineSnapshot[];
}): Promise<void> {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    console.warn("[notifications] RESEND_API_KEY or EMAIL_FROM missing; skip order email");
    return;
  }

  const supabase = createServiceRoleClient();
  const { data: user, error } = await supabase
    .from("users")
    .select("display_name, email")
    .eq("id", input.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);

  const to = user?.email?.trim() || input.order.recipient_email?.trim() || null;
  if (!to) {
    console.warn("[notifications] user email missing; skip order email", {
      userId: input.userId,
      orderId: input.order.id,
    });
    return;
  }

  const displayName =
    user?.display_name?.trim() || input.order.recipient_name?.trim() || to;
  const shipping = buildShippingInfo(input.order);
  const subscriberInfo = (input.order.metadata?.subscriber_info as Record<string, string> | undefined) ?? undefined;
  const payload = buildOrderCreatedEmail({
    displayName,
    orderId: input.order.id,
    total: formatMoney(input.order.total_cents, input.order.currency),
    createdAt: formatDateTime(input.order.created_at),
    linesText: orderLinesToText(input.lines, input.order.currency),
    linesHtml: orderLinesToHtml(input.lines, input.order.currency),
    shippingText: shipping?.text ?? null,
    shippingHtml: shipping?.html ?? null,
    subscriberName: subscriberInfo?.name ?? null,
    subscriberPhone: subscriberInfo?.phone ?? null,
    recipientName: input.order.recipient_name ?? null,
    recipientPhone: input.order.recipient_phone ?? null,
  });

  await sendEmail({ to, ...payload });
  console.info("[notifications] order email sent", {
    at: new Date().toISOString(),
    orderId: input.order.id,
    to,
  });
}
