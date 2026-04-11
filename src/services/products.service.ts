import { isMockDb } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type { Product } from "@/types/database";

/** Only products that may be attached as add-ons for a cycle. */
export function listAddonProducts(): Product[] {
  if (!isMockDb()) {
    throw new Error("SUPABASE_ADAPTER_NOT_IMPLEMENTED");
  }
  return getMockStore().listAddonProducts();
}
