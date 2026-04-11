import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type {
  AdminOrderDetail,
  AdminOrderRow,
  AdminShipmentRow,
  AdminSubscriptionRow,
} from "@/types/admin";
import type { Order, Product } from "@/types/database";

export function adminListSubscriptions(): AdminSubscriptionRow[] {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().listAdminSubscriptions();
}

export function adminListOrders(): AdminOrderRow[] {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().listAdminOrders();
}

export function adminGetOrder(id: string): AdminOrderDetail | null {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().getAdminOrderDetail(id);
}

export function adminListProducts(): Product[] {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().listAdminProducts();
}

export function adminUpdateProduct(
  id: string,
  patch: {
    is_addon_allowed?: boolean;
    price_cents?: number;
    addon_price_cents?: number;
    category_id?: string | null;
    active?: boolean;
  },
): Product | null {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().updateAdminProduct(id, patch);
}

export function adminListPendingShipments(): AdminShipmentRow[] {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().listAdminPendingShipments();
}

export function adminMarkShipped(orderId: string, trackingNumber: string): Order | null {
  if (!isMockDb()) throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  return getMockStore().markAdminOrderShipped(orderId, trackingNumber);
}
