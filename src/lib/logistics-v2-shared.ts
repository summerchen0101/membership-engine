import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Order } from "@/types/database";

export function getAppUrl(): string {
  return process.env.APP_URL?.trim().replace(/\/$/, "") ?? "";
}

export async function getOrderForShipment(orderId: string): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Order | null) ?? null;
}

export function sanitizeEcpayPersonName(input: string | null | undefined, fallback: string): string {
  const cleaned = (input ?? "")
    .replace(/\s+/g, "")
    .replace(/[^A-Za-z\u4E00-\u9FFF]/g, "");
  const value = cleaned || fallback;
  return value.slice(0, 10);
}

export function sanitizeEcpayGoodsName(input: string): string {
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
