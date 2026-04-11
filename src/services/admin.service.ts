import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import {
  sbAdminGetOrder,
  sbAdminListOrders,
  sbAdminListPendingShipments,
  sbAdminListProducts,
  sbAdminListSubscriptions,
  sbAdminMarkShipped,
  sbAdminUpdateProduct,
} from "@/lib/supabase/sb-admin";
import type {
  AdminOrderDetail,
  AdminOrderRow,
  AdminShipmentRow,
  AdminSubscriptionRow,
} from "@/types/admin";
import type { Order, Product } from "@/types/database";

export async function adminListSubscriptions(): Promise<AdminSubscriptionRow[]> {
  if (isMockDb()) return getMockStore().listAdminSubscriptions();
  return sbAdminListSubscriptions();
}

export async function adminListOrders(): Promise<AdminOrderRow[]> {
  if (isMockDb()) return getMockStore().listAdminOrders();
  return sbAdminListOrders();
}

export async function adminGetOrder(id: string): Promise<AdminOrderDetail | null> {
  if (isMockDb()) return getMockStore().getAdminOrderDetail(id);
  return sbAdminGetOrder(id);
}

export async function adminListProducts(): Promise<Product[]> {
  if (isMockDb()) return getMockStore().listAdminProducts();
  return sbAdminListProducts();
}

export async function adminUpdateProduct(
  id: string,
  patch: {
    is_addon_allowed?: boolean;
    price_cents?: number;
    addon_price_cents?: number;
    category_id?: string | null;
    active?: boolean;
  },
): Promise<Product | null> {
  if (isMockDb()) return getMockStore().updateAdminProduct(id, patch);
  return sbAdminUpdateProduct(id, patch);
}

export async function adminListPendingShipments(): Promise<AdminShipmentRow[]> {
  if (isMockDb()) return getMockStore().listAdminPendingShipments();
  return sbAdminListPendingShipments();
}

export async function adminMarkShipped(orderId: string, trackingNumber: string): Promise<Order | null> {
  if (isMockDb()) return getMockStore().markAdminOrderShipped(orderId, trackingNumber);
  return sbAdminMarkShipped(orderId, trackingNumber);
}
