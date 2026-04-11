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
        `<li style="margin:0 0 8px;">${escapeHtml(line.name)} x ${line.quantity} <span style="color:#71717a;">${escapeHtml(
          formatMoney(line.line_total_cents, currency),
        )}</span></li>`,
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
  const orderCode = input.order.id.slice(0, 8).toUpperCase();
  const subject = `Nuts & Co. 訂購確認 #${orderCode}`;
  const total = formatMoney(input.order.total_cents, input.order.currency);
  const createdAt = formatDateTime(input.order.created_at);
  const linesText = orderLinesToText(input.lines, input.order.currency);
  const linesHtml = orderLinesToHtml(input.lines, input.order.currency);

  const text = [
    `${displayName} 您好，`,
    "",
    "我們已收到你的訂購，明細如下：",
    `訂單編號：${orderCode}`,
    `建立時間：${createdAt}`,
    `總金額：${total}`,
    "",
    linesText,
    "",
    "每月訂購成立前，我們都會再寄出通知。",
    "可隨時停止，不綁約。",
    "",
    "Nuts & Co.",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,'Noto Sans TC',sans-serif;color:#18181b;line-height:1.7;padding:24px;">
      <p style="margin:0 0 16px;">${escapeHtml(displayName)} 您好，</p>
      <p style="margin:0 0 16px;">我們已收到你的訂購，明細如下：</p>
      <div style="margin:0 0 16px;padding:16px;border:1px solid #e4e4e7;border-radius:16px;background:#fafafa;">
        <p style="margin:0 0 8px;"><strong>訂單編號：</strong>${escapeHtml(orderCode)}</p>
        <p style="margin:0 0 8px;"><strong>建立時間：</strong>${escapeHtml(createdAt)}</p>
        <p style="margin:0;"><strong>總金額：</strong>${escapeHtml(total)}</p>
      </div>
      <ul style="padding-left:20px;margin:0 0 16px;">${linesHtml}</ul>
      <p style="margin:0 0 8px;color:#52525b;">每月訂購成立前，我們都會再寄出通知。</p>
      <p style="margin:0;color:#52525b;">可隨時停止，不綁約。</p>
      <p style="margin:24px 0 0;">Nuts & Co.</p>
    </div>
  `;

  await sendEmail({ to, subject, text, html });
}
