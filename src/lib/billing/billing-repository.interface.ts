import type {
  Order,
  OrderLineSnapshot,
  Product,
  Subscription,
  SubscriptionAddon,
  SubscriptionCycle,
  SubscriptionPlan,
} from "@/types/database";

export interface SubscriptionBillingContext {
  subscription: Subscription;
  plan: SubscriptionPlan;
  user_id: string;
}

export interface CreateCycleInput {
  subscription_id: string;
  billing_at: string;
  period_start: string;
  period_end: string;
}

export interface CreateOrderWithItemsInput {
  subscription_cycle_id: string;
  user_id: string;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  recipient_email?: string | null;
  shipping_carrier?: string | null;
  shipping_method?: string | null;
  shipping_address?: string | null;
  cvs_store_id?: string | null;
  cvs_store_name?: string | null;
  cvs_store_address?: string | null;
  lines: OrderLineSnapshot[];
  subtotal_cents: number;
  credit_applied_cents: number;
  total_cents: number;
  currency: string;
  subscription_id: string;
  billing_period_start: string;
  billing_period_end: string;
}

export interface AdvanceSubscriptionBillingInput {
  subscription_id: string;
  billing_interval: SubscriptionPlan["billing_interval"];
  /** Current period_end before advance (becomes new period_start) */
  current_period_end: string;
}

/**
 * Persistence layer for the billing job (mock maps or Supabase service role).
 */
export interface BillingRepository {
  listActiveSubscriptions(): Promise<Subscription[]>;

  getSubscriptionBillingContext(subscriptionId: string): Promise<SubscriptionBillingContext | null>;

  subscriptionHasAnyOrder(subscriptionId: string): Promise<boolean>;

  /** Order already exists for this cycle → duplicate billing guard */
  orderExistsForCycle(cycleId: string): Promise<boolean>;

  /** Same as unique (subscription_id, billing_at) on subscription_cycles */
  findCycleBySubscriptionAndBillingAt(
    subscriptionId: string,
    billingAt: string,
  ): Promise<SubscriptionCycle | null>;

  createCycle(input: CreateCycleInput): Promise<SubscriptionCycle>;

  getCycleById(cycleId: string): Promise<SubscriptionCycle | null>;

  /** pending → confirmed (billing job auto-confirm) */
  confirmCycleFromBillingJob(cycleId: string): Promise<SubscriptionCycle | null>;

  listAddonsForCycle(cycleId: string): Promise<SubscriptionAddon[]>;

  getProduct(productId: string): Promise<Product | null>;

  getCreditBalanceCents(userId: string): Promise<number>;

  applyCreditDeduction(userId: string, amountCents: number): Promise<void>;

  createOrderWithItems(input: CreateOrderWithItemsInput): Promise<Order>;

  markCycleBilled(cycleId: string): Promise<void>;

  advanceSubscriptionBilling(input: AdvanceSubscriptionBillingInput): Promise<Subscription>;
}
