import {
  mockNotifyCycleAutoConfirmed,
  mockNotifyOrderCreated,
  mockNotifySubscriptionCycleOpened,
} from "@/lib/notifications";
import { addonUnitPriceCents } from "@/lib/product-pricing";
import { addDays, addMonths, nowIso } from "@/lib/time";
import type {
  AdminOrderDetail,
  AdminOrderRow,
  AdminShipmentRow,
  AdminSubscriptionRow,
} from "@/types/admin";
import {
  type BillingInterval,
  type UserCreditAdjustment,
  type Order,
  type OrderLineSnapshot,
  type Product,
  type ProductCategory,
  type Subscription,
  type SubscriptionAddon,
  type SubscriptionAddonWithProduct,
  type SubscriptionCycle,
  type SubscriptionDetail,
  type SubscriptionPlan,
  type User,
  type UserCredit,
  getOrderLineSnapshots,
} from "@/types/database";

type InternalAddon = SubscriptionAddon & { updated_at: string };

/** Bump when adding/changing public `MockStore` methods so HMR does not keep a stale instance. */
const MOCK_STORE_SINGLETON_VERSION = 6;

type MockStoreGlobal = {
  __membershipMockStore?: MockStore;
  __membershipMockStoreVersion?: number;
};

function mockStoreGlobal(): MockStoreGlobal {
  return globalThis as unknown as MockStoreGlobal;
}

function monthsForInterval(interval: BillingInterval): number {
  return interval === "year" ? 12 : 1;
}

export class MockStore {
  users = new Map<string, User>();
  plans = new Map<string, SubscriptionPlan>();
  categories = new Map<string, ProductCategory>();
  products = new Map<string, Product>();
  subscriptions = new Map<string, Subscription>();
  cycles = new Map<string, SubscriptionCycle>();
  addons = new Map<string, InternalAddon>();
  orders = new Map<string, Order>();
  credits = new Map<string, UserCredit>();
  creditAdjustments = new Map<string, UserCreditAdjustment>();

  private seeded = false;

  constructor() {
    this.seed();
  }

  private seed() {
    if (this.seeded) return;
    this.seeded = true;

    const userId = "11111111-1111-4111-8111-111111111101";
    const plan20 = "22222222-2222-4222-8222-222222222201";
    const plan30 = "22222222-2222-4222-8222-222222222202";
    const plan50 = "22222222-2222-4222-8222-222222222203";
    const addonTea = "11111111-1111-4111-8111-111111111103";
    const addonSnack = "11111111-1111-4111-8111-111111111104";
    const subId = "11111111-1111-4111-8111-111111111105";
    const catBeverages = "44444444-4444-4444-8444-444444444401";
    const catSnacks = "44444444-4444-4444-8444-444444444402";

    const t = nowIso();
    const periodStart = addMonths(t, -1);
    const nextBill = addDays(t, 2);

    this.users.set(userId, {
      id: userId,
      email: "demo@example.com",
      display_name: "Demo Member",
      avatar_url: null,
      phone: null,
      address: null,
      created_at: t,
      updated_at: t,
    });

    this.plans.set(plan20, {
      id: plan20,
      slug: "packs-20-month",
      name: "20 packs / month",
      description: "輕鬆隨享",
      price_cents: 990_00,
      currency: "TWD",
      billing_interval: "month",
      trial_days: 0,
      metadata: {
        packs_per_month: 20,
        homepage_slot: 1,
        original_price_cents: 1100_00,
        card_eyebrow: "輕鬆隨享",
        monthly_credit_cents: 100_00,
        birthday_credit_cents: 150_00,
        member_day_benefit: "會員日加碼 95 折",
        benefit_notes: "適合初次開始建立每日堅果習慣",
      },
      active: true,
      created_at: t,
      updated_at: t,
    });

    this.plans.set(plan30, {
      id: plan30,
      slug: "packs-30-month",
      name: "30 packs / month",
      description: "活力日常",
      price_cents: 1450_00,
      currency: "TWD",
      billing_interval: "month",
      trial_days: 0,
      metadata: {
        packs_per_month: 30,
        homepage_slot: 2,
        original_price_cents: 1620_00,
        card_eyebrow: "活力日常",
        recommended: true,
        monthly_credit_cents: 200_00,
        birthday_credit_cents: 300_00,
        member_day_benefit: "會員日加碼 9 折",
        benefit_notes: "每月固定補充，最適合日常主力方案",
      },
      active: true,
      created_at: t,
      updated_at: t,
    });

    this.plans.set(plan50, {
      id: plan50,
      slug: "packs-50-month",
      name: "50 packs / month",
      description: "健康共享",
      price_cents: 2450_00,
      currency: "TWD",
      billing_interval: "month",
      trial_days: 0,
      metadata: {
        packs_per_month: 50,
        homepage_slot: 3,
        original_price_cents: 2750_00,
        card_eyebrow: "健康共享",
        monthly_credit_cents: 300_00,
        birthday_credit_cents: 500_00,
        member_day_benefit: "會員日加碼 88 折",
        benefit_notes: "家庭共享或高頻消耗都更划算",
      },
      active: true,
      created_at: t,
      updated_at: t,
    });

    this.categories.set(catBeverages, {
      id: catBeverages,
      name: "飲品加購",
      sort_order: 10,
      is_active: true,
      created_at: t,
      updated_at: t,
    });
    this.categories.set(catSnacks, {
      id: catSnacks,
      name: "零食加購",
      sort_order: 20,
      is_active: true,
      created_at: t,
      updated_at: t,
    });

    this.products.set(addonTea, {
      id: addonTea,
      sku: "ADDON-TEA",
      name: "加購：茶包組",
      description: "一組 12 入",
      price_cents: 12000,
      addon_price_cents: 12000,
      currency: "TWD",
      type: "addon",
      is_addon_allowed: true,
      category_id: catBeverages,
      active: true,
      metadata: { list_price_cents: 15000 },
      created_at: t,
      updated_at: t,
    });

    this.products.set(addonSnack, {
      id: addonSnack,
      sku: "ADDON-SNACK",
      name: "加購：堅果小包",
      description: "隨盒加購",
      price_cents: 8000,
      addon_price_cents: 8000,
      currency: "TWD",
      type: "addon",
      is_addon_allowed: true,
      category_id: catSnacks,
      active: true,
      metadata: { list_price_cents: 9900 },
      created_at: t,
      updated_at: t,
    });

    this.subscriptions.set(subId, {
      id: subId,
      user_id: userId,
      plan_id: plan30,
      status: "active",
      current_period_start: periodStart,
      current_period_end: nextBill,
      next_billing_at: nextBill,
      confirmation_lead_days: 3,
      metadata: {},
      created_at: t,
      updated_at: t,
    });

    this.credits.set(userId, {
      user_id: userId,
      balance_cents: 5000,
      updated_at: t,
    });

    const demoCycleId = "33333333-3333-4333-8333-333333333301";
    const demoOrderId = "33333333-3333-4333-8333-333333333302";
    const plan30Ref = this.plans.get(plan30)!;
    this.cycles.set(demoCycleId, {
      id: demoCycleId,
      subscription_id: subId,
      period_start: addDays(t, -35),
      period_end: addDays(t, -5),
      billing_at: addDays(t, -5),
      status: "billed",
      notified_at: addDays(t, -8),
      user_action_at: addDays(t, -6),
      metadata: {},
      created_at: addDays(t, -8),
      updated_at: addDays(t, -5),
    });
    this.orders.set(demoOrderId, {
      id: demoOrderId,
      subscription_cycle_id: demoCycleId,
      user_id: userId,
      status: "paid",
      subtotal_cents: plan30Ref.price_cents + 12000,
      credit_applied_cents: 0,
      total_cents: plan30Ref.price_cents + 12000,
      currency: plan30Ref.currency,
      metadata: {
        lines: [
          {
            kind: "subscription_plan" as const,
            name: plan30Ref.name,
            sku: plan30Ref.slug,
            quantity: 1,
            unit_price_cents: plan30Ref.price_cents,
            line_total_cents: plan30Ref.price_cents,
            subscription_plan_id: plan30Ref.id,
          },
          {
            kind: "addon" as const,
            name: "加購：茶包組",
            sku: "ADDON-TEA",
            quantity: 1,
            unit_price_cents: 12000,
            line_total_cents: 12000,
            product_id: addonTea,
          },
        ],
        subscription_id: subId,
        subscription_cycle_id: demoCycleId,
      },
      created_at: addDays(t, -5),
      updated_at: addDays(t, -5),
      shipped_at: null,
      tracking_number: null,
    });
  }

  private categoryForProduct(p: Product): ProductCategory | null {
    if (!p.category_id) return null;
    return this.categories.get(p.category_id) ?? null;
  }

  /** Strip joined `category` for persistence. */
  private stripCategory(p: Product): Product {
    const { category, ...rest } = p;
    void category;
    return rest;
  }

  withProductCategory(p: Product): Product {
    const c = this.categoryForProduct(p);
    return { ...this.stripCategory(p), category: c };
  }

  private isAddonVisibleInCatalog(p: Product): boolean {
    if (!p.active || !p.is_addon_allowed) return false;
    const c = this.categoryForProduct(p);
    if (p.category_id && (!c || !c.is_active)) return false;
    return true;
  }

  /** Confirm / add-on APIs: same rules as `listAddonProducts`. */
  isAddonEligibleForCatalog(p: Product): boolean {
    this.seed();
    return this.isAddonVisibleInCatalog(p);
  }

  listAddonProducts(): Product[] {
    this.seed();
    const rows = [...this.products.values()].filter((p) => this.isAddonVisibleInCatalog(p));
    return this.sortProductsForCatalog(rows).map((p) => this.withProductCategory(p));
  }

  private sortProductsForCatalog(products: Product[]): Product[] {
    return [...products].sort((a, b) => {
      const ca = this.categoryForProduct(a);
      const cb = this.categoryForProduct(b);
      const sa = ca?.sort_order ?? 9999;
      const sb = cb?.sort_order ?? 9999;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name);
    });
  }

  listPublicProducts(): Product[] {
    this.seed();
    const rows = [...this.products.values()].filter((p) => p.active);
    return this.sortProductsForCatalog(rows).map((p) => this.withProductCategory(p));
  }

  listCategoriesForAdmin(): ProductCategory[] {
    this.seed();
    return [...this.categories.values()].sort((a, b) =>
      a.sort_order !== b.sort_order ? a.sort_order - b.sort_order : a.name.localeCompare(b.name),
    );
  }

  createProductCategory(input: {
    name: string;
    sort_order?: number;
    is_active?: boolean;
  }): ProductCategory {
    this.seed();
    const t = nowIso();
    const id = crypto.randomUUID();
    const row: ProductCategory = {
      id,
      name: input.name.trim(),
      sort_order: input.sort_order ?? 0,
      is_active: input.is_active !== false,
      created_at: t,
      updated_at: t,
    };
    this.categories.set(id, row);
    return row;
  }

  updateProductCategory(
    id: string,
    patch: { name?: string; sort_order?: number; is_active?: boolean },
  ): ProductCategory | null {
    this.seed();
    const row = this.categories.get(id);
    if (!row) return null;
    const t = nowIso();
    const next: ProductCategory = {
      ...row,
      name: patch.name !== undefined ? patch.name.trim() : row.name,
      sort_order: patch.sort_order !== undefined ? patch.sort_order : row.sort_order,
      is_active: patch.is_active !== undefined ? patch.is_active : row.is_active,
      updated_at: t,
    };
    this.categories.set(id, next);
    return next;
  }

  deleteProductCategory(id: string): boolean {
    this.seed();
    if (!this.categories.has(id)) return false;
    for (const p of this.products.values()) {
      if (p.category_id === id) {
        this.products.set(p.id, { ...this.stripCategory(p), category_id: null, updated_at: nowIso() });
      }
    }
    this.categories.delete(id);
    return true;
  }

  createProduct(input: {
    name: string;
    sku?: string;
    price_cents: number;
    addon_price_cents?: number;
    currency?: string;
    is_addon_allowed?: boolean;
    category_id?: string | null;
    is_active?: boolean;
    description?: string | null;
  }): Product {
    this.seed();
    const t = nowIso();
    const id = crypto.randomUUID();
    const sku = input.sku?.trim() || `SKU-${id.slice(0, 8).toUpperCase()}`;
    if ([...this.products.values()].some((p) => p.sku === sku)) throw new Error("SKU_EXISTS");
    const price = Math.max(0, Math.floor(input.price_cents));
    const addonPrice =
      input.addon_price_cents !== undefined ? Math.max(0, Math.floor(input.addon_price_cents)) : price;
    const catId = input.category_id ?? null;
    if (catId && !this.categories.has(catId)) throw new Error("CATEGORY_NOT_FOUND");
    const row: Product = {
      id,
      sku,
      name: input.name.trim(),
      description: input.description ?? null,
      price_cents: price,
      addon_price_cents: addonPrice,
      currency: input.currency ?? "TWD",
      type: "addon",
      is_addon_allowed: input.is_addon_allowed === true,
      category_id: catId,
      active: input.is_active !== false,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.products.set(id, row);
    return this.withProductCategory(row);
  }

  updateProduct(
    id: string,
    patch: {
      name?: string;
      price_cents?: number;
      addon_price_cents?: number;
      is_addon_allowed?: boolean;
      category_id?: string | null;
      active?: boolean;
      is_active?: boolean;
    },
  ): Product | null {
    this.seed();
    const row = this.products.get(id);
    if (!row) return null;
    const t = nowIso();
    const active =
      patch.active !== undefined
        ? patch.active
        : patch.is_active !== undefined
          ? patch.is_active
          : row.active;
    let category_id = row.category_id;
    if (patch.category_id !== undefined) {
      if (patch.category_id !== null && !this.categories.has(patch.category_id)) {
        throw new Error("CATEGORY_NOT_FOUND");
      }
      category_id = patch.category_id;
    }
    const next: Product = {
      ...this.stripCategory(row),
      name: patch.name !== undefined ? patch.name.trim() : row.name,
      price_cents:
        patch.price_cents !== undefined ? Math.max(0, Math.floor(patch.price_cents)) : row.price_cents,
      addon_price_cents:
        patch.addon_price_cents !== undefined
          ? Math.max(0, Math.floor(patch.addon_price_cents))
          : row.addon_price_cents,
      is_addon_allowed:
        patch.is_addon_allowed !== undefined ? patch.is_addon_allowed : row.is_addon_allowed,
      category_id,
      active,
      updated_at: t,
    };
    this.products.set(id, next);
    return this.withProductCategory(next);
  }

  /** Public catalog: active plans, packs ascending when `metadata.packs_per_month` is set. */
  listActiveSubscriptionPlansOrdered(): SubscriptionPlan[] {
    this.seed();
    return [...this.plans.values()]
      .filter((p) => p.active)
      .sort((a, b) => {
        const pa =
          typeof a.metadata?.packs_per_month === "number" ? a.metadata.packs_per_month : 0;
        const pb =
          typeof b.metadata?.packs_per_month === "number" ? b.metadata.packs_per_month : 0;
        return pa - pb;
      });
  }

  listAdminPlans(): SubscriptionPlan[] {
    this.seed();
    return [...this.plans.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  createSubscriptionPlan(input: {
    slug: string;
    name: string;
    description?: string | null;
    price_cents: number;
    currency?: string;
    billing_interval?: BillingInterval;
    trial_days?: number;
    active?: boolean;
    packs_per_month?: number | null;
    homepage_slot?: number | null;
    original_price_cents?: number | null;
    recommended?: boolean;
    card_eyebrow?: string | null;
    monthly_credit_cents?: number | null;
    birthday_credit_cents?: number | null;
    member_day_benefit?: string | null;
    benefit_notes?: string | null;
  }): SubscriptionPlan {
    this.seed();
    const slug = input.slug.trim();
    if (!slug) throw new Error("PLAN_SLUG_REQUIRED");
    if ([...this.plans.values()].some((plan) => plan.slug === slug)) throw new Error("PLAN_SLUG_EXISTS");

    const t = nowIso();
    const row: SubscriptionPlan = {
      id: crypto.randomUUID(),
      slug,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      price_cents: Math.max(0, Math.floor(input.price_cents)),
      currency: input.currency?.trim() || "TWD",
      billing_interval: input.billing_interval ?? "month",
      trial_days: Math.max(0, Math.floor(input.trial_days ?? 0)),
      metadata: {
        ...(input.packs_per_month != null
          ? { packs_per_month: Math.max(0, Math.floor(input.packs_per_month)) }
          : {}),
        ...(input.homepage_slot != null
          ? { homepage_slot: Math.max(1, Math.floor(input.homepage_slot)) }
          : {}),
        ...(input.original_price_cents != null
          ? { original_price_cents: Math.max(0, Math.floor(input.original_price_cents)) }
          : {}),
        ...(input.recommended ? { recommended: true } : {}),
        ...(input.card_eyebrow?.trim() ? { card_eyebrow: input.card_eyebrow.trim() } : {}),
        ...(input.monthly_credit_cents != null
          ? { monthly_credit_cents: Math.max(0, Math.floor(input.monthly_credit_cents)) }
          : {}),
        ...(input.birthday_credit_cents != null
          ? { birthday_credit_cents: Math.max(0, Math.floor(input.birthday_credit_cents)) }
          : {}),
        ...(input.member_day_benefit?.trim()
          ? { member_day_benefit: input.member_day_benefit.trim() }
          : {}),
        ...(input.benefit_notes?.trim() ? { benefit_notes: input.benefit_notes.trim() } : {}),
      },
      active: input.active !== false,
      created_at: t,
      updated_at: t,
    };
    this.plans.set(row.id, row);
    return row;
  }

  updateSubscriptionPlan(
    id: string,
    patch: {
      slug?: string;
      name?: string;
      description?: string | null;
      price_cents?: number;
      currency?: string;
      billing_interval?: BillingInterval;
      trial_days?: number;
      active?: boolean;
      packs_per_month?: number | null;
      homepage_slot?: number | null;
      original_price_cents?: number | null;
      recommended?: boolean;
      card_eyebrow?: string | null;
      monthly_credit_cents?: number | null;
      birthday_credit_cents?: number | null;
      member_day_benefit?: string | null;
      benefit_notes?: string | null;
    },
  ): SubscriptionPlan | null {
    this.seed();
    const row = this.plans.get(id);
    if (!row) return null;

    const slug = patch.slug !== undefined ? patch.slug.trim() : row.slug;
    if (!slug) throw new Error("PLAN_SLUG_REQUIRED");
    if ([...this.plans.values()].some((plan) => plan.id !== id && plan.slug === slug)) {
      throw new Error("PLAN_SLUG_EXISTS");
    }

    const metadata = { ...row.metadata };
    if (patch.packs_per_month !== undefined) {
      if (patch.packs_per_month == null) {
        delete metadata.packs_per_month;
      } else {
        metadata.packs_per_month = Math.max(0, Math.floor(patch.packs_per_month));
      }
    }
    if (patch.homepage_slot !== undefined) {
      if (patch.homepage_slot == null) {
        delete metadata.homepage_slot;
      } else {
        metadata.homepage_slot = Math.max(1, Math.floor(patch.homepage_slot));
      }
    }
    if (patch.original_price_cents !== undefined) {
      if (patch.original_price_cents == null) {
        delete metadata.original_price_cents;
      } else {
        metadata.original_price_cents = Math.max(0, Math.floor(patch.original_price_cents));
      }
    }
    if (patch.recommended !== undefined) {
      if (patch.recommended) metadata.recommended = true;
      else delete metadata.recommended;
    }
    if (patch.card_eyebrow !== undefined) {
      const value = patch.card_eyebrow?.trim();
      if (value) metadata.card_eyebrow = value;
      else delete metadata.card_eyebrow;
    }
    if (patch.monthly_credit_cents !== undefined) {
      if (patch.monthly_credit_cents == null) delete metadata.monthly_credit_cents;
      else metadata.monthly_credit_cents = Math.max(0, Math.floor(patch.monthly_credit_cents));
    }
    if (patch.birthday_credit_cents !== undefined) {
      if (patch.birthday_credit_cents == null) delete metadata.birthday_credit_cents;
      else metadata.birthday_credit_cents = Math.max(0, Math.floor(patch.birthday_credit_cents));
    }
    if (patch.member_day_benefit !== undefined) {
      const value = patch.member_day_benefit?.trim();
      if (value) metadata.member_day_benefit = value;
      else delete metadata.member_day_benefit;
    }
    if (patch.benefit_notes !== undefined) {
      const value = patch.benefit_notes?.trim();
      if (value) metadata.benefit_notes = value;
      else delete metadata.benefit_notes;
    }

    const next: SubscriptionPlan = {
      ...row,
      slug,
      name: patch.name !== undefined ? patch.name.trim() : row.name,
      description:
        patch.description !== undefined ? patch.description?.trim() || null : row.description,
      price_cents:
        patch.price_cents !== undefined ? Math.max(0, Math.floor(patch.price_cents)) : row.price_cents,
      currency: patch.currency !== undefined ? patch.currency.trim() || "TWD" : row.currency,
      billing_interval: patch.billing_interval ?? row.billing_interval,
      trial_days:
        patch.trial_days !== undefined ? Math.max(0, Math.floor(patch.trial_days)) : row.trial_days,
      metadata,
      active: patch.active !== undefined ? patch.active : row.active,
      updated_at: nowIso(),
    };
    this.plans.set(id, next);
    return next;
  }

  upsertUserFromCheckoutProfile(input: {
    name: string;
    phone: string;
    email: string;
    address: string;
  }): User {
    this.seed();
    const normalizedEmail = input.email.trim().toLowerCase();
    const t = nowIso();
    for (const u of this.users.values()) {
      if (u.email?.trim().toLowerCase() === normalizedEmail) {
        const updated: User = {
          ...u,
          display_name: input.name.trim(),
          phone: input.phone.trim(),
          address: input.address.trim(),
          email: input.email.trim(),
          updated_at: t,
        };
        this.users.set(u.id, updated);
        return updated;
      }
    }
    const id = crypto.randomUUID();
    const user: User = {
      id,
      email: input.email.trim(),
      display_name: input.name.trim(),
      avatar_url: null,
      phone: input.phone.trim(),
      address: input.address.trim(),
      created_at: t,
      updated_at: t,
    };
    this.users.set(id, user);
    if (!this.credits.has(id)) {
      this.credits.set(id, { user_id: id, balance_cents: 0, updated_at: t });
    }
    return user;
  }

  checkoutCreateSubscription(input: {
    plan_id: string;
    name: string;
    phone: string;
    email: string;
    address: string;
    next_billing_at?: string;
  }): Subscription {
    const user = this.upsertUserFromCheckoutProfile({
      name: input.name,
      phone: input.phone,
      email: input.email,
      address: input.address,
    });
    return this.createSubscription({
      user_id: user.id,
      plan_id: input.plan_id,
      next_billing_at: input.next_billing_at,
    });
  }

  createSubscription(input: {
    user_id: string;
    plan_id: string;
    next_billing_at?: string;
  }): Subscription {
    this.seed();
    const plan = this.plans.get(input.plan_id);
    if (!plan) throw new Error("PLAN_NOT_FOUND");
    if (!this.users.has(input.user_id)) throw new Error("USER_NOT_FOUND");

    const t = nowIso();
    const id = crypto.randomUUID();
    const nb = input.next_billing_at ?? addDays(t, 2);
    const periodStart = addMonths(nb, -monthsForInterval(plan.billing_interval));

    const sub: Subscription = {
      id,
      user_id: input.user_id,
      plan_id: plan.id,
      status: "active",
      current_period_start: periodStart,
      current_period_end: nb,
      next_billing_at: nb,
      confirmation_lead_days: 3,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.subscriptions.set(id, sub);
    this.openCycleIfDue(sub);
    return sub;
  }

  /**
   * Ensures a `pending` cycle row exists for `subscription.next_billing_at` (confirm page / GET payload).
   * Unlike `openCycleIfDue`, does not wait for the confirmation lead window.
   */
  ensureCycleForNextBilling(subscriptionId: string): SubscriptionCycle {
    this.seed();
    const sub = this.subscriptions.get(subscriptionId);
    if (!sub) throw new Error("SUBSCRIPTION_NOT_FOUND");
    const nb = sub.next_billing_at;
    const existing = [...this.cycles.values()].find(
      (c) => c.subscription_id === sub.id && c.billing_at === nb,
    );
    if (existing) return existing;

    const t = nowIso();
    const cycle: SubscriptionCycle = {
      id: crypto.randomUUID(),
      subscription_id: sub.id,
      period_start: sub.current_period_start,
      period_end: sub.current_period_end,
      billing_at: nb,
      status: "pending",
      notified_at: t,
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.cycles.set(cycle.id, cycle);
    mockNotifySubscriptionCycleOpened({
      userId: sub.user_id,
      subscriptionId: sub.id,
      cycleId: cycle.id,
      billingAt: nb,
    });
    return cycle;
  }

  deleteAddonsForCycle(cycleId: string): void {
    this.seed();
    for (const [id, a] of [...this.addons.entries()]) {
      if (a.subscription_cycle_id === cycleId) this.addons.delete(id);
    }
  }

  /** Billing window: now >= next_billing_at - leadDays */
  private openCycleIfDue(sub: Subscription): SubscriptionCycle | null {
    const nb = sub.next_billing_at;
    const openAt = addDays(nb, -sub.confirmation_lead_days);
    if (new Date(nowIso()) < new Date(openAt)) return null;

    const existing = [...this.cycles.values()].find(
      (c) => c.subscription_id === sub.id && c.billing_at === nb,
    );
    if (existing) return existing;

    const t = nowIso();
    const cycle: SubscriptionCycle = {
      id: crypto.randomUUID(),
      subscription_id: sub.id,
      period_start: sub.current_period_start,
      period_end: sub.current_period_end,
      billing_at: nb,
      status: "pending",
      notified_at: t,
      user_action_at: null,
      metadata: {},
      created_at: t,
      updated_at: t,
    };
    this.cycles.set(cycle.id, cycle);
    mockNotifySubscriptionCycleOpened({
      userId: sub.user_id,
      subscriptionId: sub.id,
      cycleId: cycle.id,
      billingAt: nb,
    });
    return cycle;
  }

  /**
   * Cycles whose `billing_at` has passed and are not finished.
   * Sorted for deterministic multi-subscription runs.
   */
  private dueCyclesForBilling(): SubscriptionCycle[] {
    const nowMs = Date.now();
    return [...this.cycles.values()]
      .filter((c) => {
        if (c.status === "billed" || c.status === "skipped") return false;
        return new Date(c.billing_at).getTime() <= nowMs;
      })
      .sort((a, b) => {
        const d = new Date(a.billing_at).getTime() - new Date(b.billing_at).getTime();
        if (d !== 0) return d;
        return a.id.localeCompare(b.id);
      });
  }

  /** At `billing_at`, pending → auto_confirmed (same billing outcome as manual confirm). */
  private applyAutoConfirmAtBillingDeadline(cycle: SubscriptionCycle): void {
    if (cycle.status !== "pending") return;
    const sub = this.subscriptions.get(cycle.subscription_id);
    if (!sub) return;

    const t = nowIso();
    const metadata: Record<string, unknown> = {
      ...cycle.metadata,
      confirmation: {
        source: "auto_deadline" as const,
        resolved_at: t,
      },
    };

    this.patchCycle(cycle.id, {
      status: "auto_confirmed",
      metadata,
      updated_at: t,
    });

    mockNotifyCycleAutoConfirmed({
      userId: sub.user_id,
      subscriptionId: sub.id,
      cycleId: cycle.id,
      billingAt: cycle.billing_at,
    });
  }

  /**
   * Billing pipeline: (1) open confirmation cycles, (2) at deadline auto-confirm pending,
   * (3) create order with line snapshot (plan + addons).
   */
  private processDueCycles(): void {
    for (const snapshot of this.dueCyclesForBilling()) {
      const cycle = this.cycles.get(snapshot.id);
      if (!cycle || cycle.status === "billed" || cycle.status === "skipped") continue;

      if (cycle.status === "pending") {
        this.applyAutoConfirmAtBillingDeadline(cycle);
      }

      const ready = this.cycles.get(cycle.id);
      if (!ready || ready.status === "billed" || ready.status === "skipped") continue;
      if (ready.status === "confirmed" || ready.status === "auto_confirmed") {
        this.createOrderForCycle(ready.id);
      }
    }
  }

  private patchCycle(id: string, patch: Partial<SubscriptionCycle>) {
    const c = this.cycles.get(id);
    if (!c) return;
    this.cycles.set(id, { ...c, ...patch });
  }

  private buildOrderLineSnapshots(plan: SubscriptionPlan, addonRows: InternalAddon[]): OrderLineSnapshot[] {
    const lines: OrderLineSnapshot[] = [
      {
        kind: "subscription_plan",
        name: plan.name,
        sku: plan.slug,
        quantity: 1,
        unit_price_cents: plan.price_cents,
        line_total_cents: plan.price_cents,
        subscription_plan_id: plan.id,
      },
    ];

    const sorted = [...addonRows].sort((a, b) => {
      const pa = this.products.get(a.product_id);
      const pb = this.products.get(b.product_id);
      return (pa?.sku ?? a.product_id).localeCompare(pb?.sku ?? b.product_id);
    });

    for (const row of sorted) {
      const product = this.products.get(row.product_id);
      const lineTotal = row.unit_price_cents * row.quantity;
      lines.push({
        kind: "addon",
        name: product?.name ?? "加購品（資料缺失）",
        sku: product?.sku ?? null,
        quantity: row.quantity,
        unit_price_cents: row.unit_price_cents,
        line_total_cents: lineTotal,
        product_id: row.product_id,
      });
    }

    return lines;
  }

  private createOrderForCycle(cycleId: string) {
    const cycle = this.cycles.get(cycleId);
    if (!cycle || cycle.status === "billed") return;
    const already = [...this.orders.values()].some((o) => o.subscription_cycle_id === cycleId);
    if (already) return;

    const sub = this.subscriptions.get(cycle.subscription_id);
    if (!sub) return;
    const plan = this.plans.get(sub.plan_id);
    if (!plan) return;

    const addonLines = [...this.addons.values()].filter((a) => a.subscription_cycle_id === cycleId);
    const lines = this.buildOrderLineSnapshots(plan, addonLines);
    const subtotal = lines.reduce((sum, line) => sum + line.line_total_cents, 0);

    const creditRow = this.credits.get(sub.user_id);
    const balance = creditRow?.balance_cents ?? 0;
    const addonPrepaid = addonLines.reduce((s, a) => s + Math.max(0, a.credit_used_cents ?? 0), 0);
    const metaCredit = (cycle.metadata as { credit_to_apply_cents?: number }).credit_to_apply_cents ?? 0;
    const remainingAfterAddon = Math.max(0, subtotal - addonPrepaid);
    const planCreditApplied = Math.max(0, Math.min(balance, remainingAfterAddon, metaCredit));
    const creditApplied = addonPrepaid + planCreditApplied;

    if (planCreditApplied > 0 && creditRow) {
      creditRow.balance_cents -= planCreditApplied;
      creditRow.updated_at = nowIso();
    }

    const total = Math.max(0, subtotal - creditApplied);
    const t = nowIso();
    const addonLineCount = lines.filter((l) => l.kind === "addon").length;
    const order: Order = {
      id: crypto.randomUUID(),
      subscription_cycle_id: cycleId,
      user_id: sub.user_id,
      status: "draft",
      subtotal_cents: subtotal,
      credit_applied_cents: creditApplied,
      total_cents: total,
      currency: plan.currency,
      metadata: {
        lines,
        subscription_id: sub.id,
        subscription_cycle_id: cycleId,
      },
      created_at: t,
      updated_at: t,
      shipped_at: null,
      tracking_number: null,
    };
    this.orders.set(order.id, order);

    this.patchCycle(cycleId, { status: "billed", updated_at: t });

    const months = monthsForInterval(plan.billing_interval);
    const newEnd = addMonths(sub.current_period_end, months);
    this.subscriptions.set(sub.id, {
      ...sub,
      current_period_start: sub.current_period_end,
      current_period_end: newEnd,
      next_billing_at: newEnd,
      updated_at: t,
    });

    mockNotifyOrderCreated({
      userId: sub.user_id,
      orderId: order.id,
      totalCents: total,
      lineCount: lines.length,
      addonLineCount,
    });
  }

  syncEngine(): void {
    this.seed();
    for (const sub of this.subscriptions.values()) {
      if (sub.status !== "active") continue;
      this.openCycleIfDue(sub);
    }
    this.processDueCycles();
  }

  getSubscription(id: string): SubscriptionDetail | null {
    this.seed();
    this.syncEngine();

    const subscription = this.subscriptions.get(id);
    if (!subscription) return null;
    const plan = this.plans.get(subscription.plan_id);
    const user = this.users.get(subscription.user_id);
    if (!plan || !user) return null;

    const cycles = [...this.cycles.values()]
      .filter((c) => c.subscription_id === id)
      .sort((a, b) => (a.billing_at < b.billing_at ? 1 : -1));

    const pending = cycles.find((c) => c.billing_at === subscription.next_billing_at && c.status === "pending");

    let pendingWithAddons: SubscriptionDetail["pending_cycle"] = null;
    if (pending) {
      const addonRows = [...this.addons.values()].filter((a) => a.subscription_cycle_id === pending.id);
      const addons: SubscriptionAddonWithProduct[] = addonRows.map((a) => {
        const product = this.products.get(a.product_id)!;
        return { ...a, product };
      });
      pendingWithAddons = { ...pending, addons };
    }

    return {
      subscription,
      plan,
      user,
      credits: this.credits.get(user.id) ?? null,
      pending_cycle: pendingWithAddons,
      recent_cycles: cycles.slice(0, 5),
    };
  }

  confirmCycle(cycleId: string, creditToApplyCents?: number): SubscriptionCycle {
    this.syncEngine();
    const cycle = this.cycles.get(cycleId);
    if (!cycle) throw new Error("CYCLE_NOT_FOUND");
    if (cycle.status !== "pending") throw new Error("CYCLE_NOT_PENDING");

    const t = nowIso();
    const metadata: Record<string, unknown> = {
      ...cycle.metadata,
      confirmation: {
        source: "user" as const,
        resolved_at: t,
      },
    };
    if (creditToApplyCents != null && creditToApplyCents > 0) {
      metadata.credit_to_apply_cents = creditToApplyCents;
    }

    const updated: SubscriptionCycle = {
      ...cycle,
      status: "confirmed",
      user_action_at: t,
      metadata,
      updated_at: t,
    };
    this.cycles.set(cycleId, updated);
    return updated;
  }

  upsertAddon(cycleId: string, productId: string, quantity: number): InternalAddon | null {
    this.syncEngine();
    const cycle = this.cycles.get(cycleId);
    if (!cycle) throw new Error("CYCLE_NOT_FOUND");
    if (cycle.status !== "pending") throw new Error("CYCLE_NOT_PENDING");

    const product = this.products.get(productId);
    if (!product || !this.isAddonVisibleInCatalog(product)) throw new Error("PRODUCT_NOT_ALLOWED");

    const t = nowIso();
    const unit = addonUnitPriceCents(product);
    const existing = [...this.addons.values()].find(
      (a) => a.subscription_cycle_id === cycleId && a.product_id === productId,
    );

    if (quantity <= 0) {
      if (existing) this.addons.delete(existing.id);
      return null;
    }

    if (existing) {
      const row: InternalAddon = {
        ...existing,
        quantity,
        unit_price_cents: unit,
        currency: product.currency,
        subscription_id: cycle.subscription_id,
        credit_used_cents: existing.credit_used_cents ?? 0,
        updated_at: t,
      };
      this.addons.set(existing.id, row);
      return row;
    }
    const id = crypto.randomUUID();
    const row: InternalAddon = {
      id,
      subscription_cycle_id: cycleId,
      subscription_id: cycle.subscription_id,
      product_id: productId,
      quantity,
      unit_price_cents: unit,
      credit_used_cents: 0,
      currency: product.currency,
      created_at: t,
      updated_at: t,
    };
    this.addons.set(id, row);
    return row;
  }

  listAdminSubscriptions(): AdminSubscriptionRow[] {
    this.seed();
    this.syncEngine();
    return [...this.subscriptions.values()]
      .map((sub) => {
        const user = this.users.get(sub.user_id);
        const plan = this.plans.get(sub.plan_id);
        if (!user || !plan) return null;
        return {
          id: sub.id,
          user_name: user.display_name ?? user.email ?? "—",
          user_email: user.email,
          plan_name: plan.name,
          status: sub.status,
          next_billing_at: sub.next_billing_at,
        } satisfies AdminSubscriptionRow;
      })
      .filter((r): r is AdminSubscriptionRow => r != null)
      .sort((a, b) => (a.next_billing_at < b.next_billing_at ? 1 : -1));
  }

  listAdminOrders(): AdminOrderRow[] {
    this.seed();
    this.syncEngine();
    return [...this.orders.values()]
      .map((o) => this.toAdminOrderRow(o))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }

  getAdminOrderDetail(id: string): AdminOrderDetail | null {
    this.seed();
    this.syncEngine();
    const order = this.orders.get(id);
    if (!order) return null;
    const user = this.users.get(order.user_id);
    if (!user) return null;
    const lines = getOrderLineSnapshots(order);
    const addon_lines = lines.filter((l) => l.kind === "addon");
    const base = this.toAdminOrderRow(order);
    return {
      ...base,
      user: {
        id: user.id,
        display_name: user.display_name,
        email: user.email,
        phone: user.phone ?? null,
        address: user.address ?? null,
      },
      subtotal_cents: order.subtotal_cents,
      credit_applied_cents: order.credit_applied_cents,
      lines,
      addon_lines,
    };
  }

  private toAdminOrderRow(o: Order): AdminOrderRow {
    const user = this.users.get(o.user_id);
    return {
      id: o.id,
      user_display: user?.display_name ?? user?.email ?? o.user_id.slice(0, 8),
      total_cents: o.total_cents,
      currency: o.currency,
      status: o.status,
      created_at: o.created_at,
      shipped_at: o.shipped_at,
      tracking_number: o.tracking_number,
    };
  }

  listAdminProducts(): Product[] {
    this.seed();
    const rows = [...this.products.values()];
    return this.sortProductsForCatalog(rows).map((p) => this.withProductCategory(p));
  }

  listAdminCredits() {
    this.seed();
    return [...this.users.values()]
      .map((user) => {
        const credit = this.credits.get(user.id);
        return {
          user_id: user.id,
          user_display: user.display_name ?? user.email ?? user.id.slice(0, 8),
          user_email: user.email,
          balance_cents: credit?.balance_cents ?? 0,
          updated_at: credit?.updated_at ?? user.updated_at,
        };
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  adjustUserCredit(input: { user_id: string; delta_cents: number; reason?: string | null }) {
    this.seed();
    const user = this.users.get(input.user_id);
    if (!user) throw new Error("USER_NOT_FOUND");

    const delta = Math.trunc(input.delta_cents);
    if (!Number.isFinite(delta) || delta === 0) throw new Error("INVALID_CREDIT_DELTA");

    const t = nowIso();
    const current = this.credits.get(user.id) ?? { user_id: user.id, balance_cents: 0, updated_at: t };
    const nextBalance = current.balance_cents + delta;
    if (nextBalance < 0) throw new Error("CREDIT_BALANCE_NEGATIVE");

    const nextCredit: UserCredit = {
      ...current,
      balance_cents: nextBalance,
      updated_at: t,
    };
    this.credits.set(user.id, nextCredit);

    const adjustment: UserCreditAdjustment = {
      id: crypto.randomUUID(),
      user_id: user.id,
      delta_cents: delta,
      reason: input.reason?.trim() || null,
      created_at: t,
    };
    this.creditAdjustments.set(adjustment.id, adjustment);

    return { credit: nextCredit, adjustment };
  }

  listRecentCreditAdjustments(limit = 20) {
    this.seed();
    return [...this.creditAdjustments.values()]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((row) => {
        const user = this.users.get(row.user_id);
        return {
          ...row,
          user_display: user?.display_name ?? user?.email ?? row.user_id.slice(0, 8),
          user_email: user?.email ?? null,
        };
      });
  }

  updateAdminProduct(
    id: string,
    patch: {
      is_addon_allowed?: boolean;
      price_cents?: number;
      addon_price_cents?: number;
      category_id?: string | null;
      active?: boolean;
    },
  ): Product | null {
    return this.updateProduct(id, patch);
  }

  listAdminPendingShipments(): AdminShipmentRow[] {
    this.seed();
    this.syncEngine();
    return [...this.orders.values()]
      .filter(
        (o) =>
          o.shipped_at == null &&
          o.status !== "cancelled" &&
          o.status !== "fulfilled",
      )
      .map((o) => this.toAdminOrderRow(o))
      .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  }

  markAdminOrderShipped(orderId: string, trackingNumber: string): Order | null {
    this.seed();
    const o = this.orders.get(orderId);
    if (!o) return null;
    if (o.shipped_at != null) return null;
    const t = nowIso();
    const next: Order = {
      ...o,
      shipped_at: t,
      tracking_number: trackingNumber.trim() || null,
      status: "fulfilled",
      updated_at: t,
    };
    this.orders.set(orderId, next);
    return next;
  }
}

export function getMockStore(): MockStore {
  const g = mockStoreGlobal();
  const stale =
    !g.__membershipMockStore ||
    g.__membershipMockStoreVersion !== MOCK_STORE_SINGLETON_VERSION ||
    typeof g.__membershipMockStore.listActiveSubscriptionPlansOrdered !== "function" ||
    typeof g.__membershipMockStore.listAdminPlans !== "function" ||
    typeof g.__membershipMockStore.listAdminSubscriptions !== "function" ||
    typeof g.__membershipMockStore.listAdminCredits !== "function" ||
    typeof g.__membershipMockStore.ensureCycleForNextBilling !== "function" ||
    typeof g.__membershipMockStore.listCategoriesForAdmin !== "function";
  if (stale) {
    g.__membershipMockStore = new MockStore();
    g.__membershipMockStoreVersion = MOCK_STORE_SINGLETON_VERSION;
  }
  const store = g.__membershipMockStore;
  if (!store) throw new Error("MockStore failed to initialize");
  return store;
}
