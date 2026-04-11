import { formatMoney } from "@/lib/format-money";
import { formatDateTime } from "@/lib/date-display";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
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
}): { subject: string; text: string; html: string } {
  const orderCode = input.orderId.slice(0, 8).toUpperCase();
  const subject = `Nuts & Co. 訂購確認 #${orderCode}`;
  const text = [
    `${input.displayName} 您好，`,
    "",
    "我們已收到你的訂購，明細如下：",
    `訂單編號：${orderCode}`,
    `建立時間：${input.createdAt}`,
    `總金額：${input.total}`,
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
  });

  await sendEmail({ to: email, ...payload });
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

  const to = user?.email?.trim();
  if (!to) {
    console.warn("[notifications] user email missing; skip order email", { userId: input.userId, orderId: input.order.id });
    return;
  }

  const displayName = user?.display_name?.trim() || to;
  const payload = buildOrderCreatedEmail({
    displayName,
    orderId: input.order.id,
    total: formatMoney(input.order.total_cents, input.order.currency),
    createdAt: formatDateTime(input.order.created_at),
    linesText: orderLinesToText(input.lines, input.order.currency),
    linesHtml: orderLinesToHtml(input.lines, input.order.currency),
  });

  await sendEmail({ to, ...payload });
}
