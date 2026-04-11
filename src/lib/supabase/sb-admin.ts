import { mapOrderRow, mapUserRow } from "@/lib/supabase/mappers";
import { sbListAdminProducts, sbUpdateProduct } from "@/lib/supabase/sb-catalog";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { nowIso } from "@/lib/time";
import type {
  AdminOrderDetail,
  AdminOrderRow,
  AdminShipmentRow,
  AdminSubscriptionRow,
} from "@/types/admin";
import type { Order, Product } from "@/types/database";
import { getOrderLineSnapshots } from "@/types/database";

export async function sbAdminListSubscriptions(): Promise<AdminSubscriptionRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id, status, next_billing_at, users (display_name, email), subscription_plans (name)")
    .order("next_billing_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    const p = r.subscription_plans as { name?: string } | null;
    return {
      id: r.id as string,
      user_name: u?.display_name ?? u?.email ?? "—",
      user_email: u?.email ?? null,
      plan_name: p?.name ?? "—",
      status: r.status as AdminSubscriptionRow["status"],
      next_billing_at: r.next_billing_at as string,
    };
  });
}

export async function sbAdminListOrders(): Promise<AdminOrderRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, total_cents, currency, status, created_at, shipped_at, tracking_number, users (display_name, email)")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    return {
      id: r.id as string,
      user_display: u?.display_name ?? u?.email ?? (r.user_id as string)?.slice(0, 8) ?? "—",
      total_cents: r.total_cents as number,
      currency: r.currency as string,
      status: r.status as AdminOrderRow["status"],
      created_at: r.created_at as string,
      shipped_at: (r.shipped_at as string | null) ?? null,
      tracking_number: (r.tracking_number as string | null) ?? null,
    };
  });
}

export async function sbAdminGetOrder(id: string): Promise<AdminOrderDetail | null> {
  const supabase = createServiceRoleClient();
  const { data: order, error } = await supabase.from("orders").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) return null;

  const o = mapOrderRow(order as Record<string, unknown>);
  const { data: userRow } = await supabase.from("users").select("*").eq("id", o.user_id).maybeSingle();
  if (!userRow) return null;
  const user = mapUserRow(userRow as Record<string, unknown>);
  const lines = getOrderLineSnapshots(o);
  const addon_lines = lines.filter((l) => l.kind === "addon");
  const base: AdminOrderRow = {
    id: o.id,
    user_display: user.display_name ?? user.email ?? o.user_id.slice(0, 8),
    total_cents: o.total_cents,
    currency: o.currency,
    status: o.status,
    created_at: o.created_at,
    shipped_at: o.shipped_at,
    tracking_number: o.tracking_number,
  };
  return {
    ...base,
    user: {
      id: user.id,
      display_name: user.display_name,
      email: user.email,
      phone: user.phone ?? null,
      address: user.address ?? null,
    },
    subtotal_cents: o.subtotal_cents,
    credit_applied_cents: o.credit_applied_cents,
    lines,
    addon_lines,
  };
}

export async function sbAdminListPendingShipments(): Promise<AdminShipmentRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, total_cents, currency, status, created_at, shipped_at, tracking_number, users (display_name, email)")
    .is("shipped_at", null)
    .not("status", "eq", "cancelled")
    .not("status", "eq", "fulfilled")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>;
    const u = r.users as { display_name?: string | null; email?: string | null } | null;
    return {
      id: r.id as string,
      user_display: u?.display_name ?? u?.email ?? "—",
      total_cents: r.total_cents as number,
      currency: r.currency as string,
      status: r.status as AdminShipmentRow["status"],
      created_at: r.created_at as string,
      shipped_at: (r.shipped_at as string | null) ?? null,
      tracking_number: (r.tracking_number as string | null) ?? null,
    };
  });
}

export async function sbAdminMarkShipped(orderId: string, trackingNumber: string): Promise<Order | null> {
  const supabase = createServiceRoleClient();
  const { data: existing } = await supabase.from("orders").select("shipped_at").eq("id", orderId).maybeSingle();
  if (!existing || existing.shipped_at != null) return null;
  const t = nowIso();
  const { data, error } = await supabase
    .from("orders")
    .update({
      shipped_at: t,
      tracking_number: trackingNumber.trim() || null,
      status: "fulfilled",
      updated_at: t,
    })
    .eq("id", orderId)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapOrderRow(data as Record<string, unknown>);
}

export { sbListAdminProducts as sbAdminListProducts, sbUpdateProduct as sbAdminUpdateProduct };
