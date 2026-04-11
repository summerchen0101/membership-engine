/**
 * In-memory mock is the default for subscriptions, admin, products, confirm, etc.
 * Set `USE_MOCK_DB=false` only when you want Supabase-backed code paths (e.g. billing cron).
 *
 * Uses bracket access so Next.js is less likely to inline a stale value at build time.
 */
let devWarnedSupabaseMode = false;

function readUseMockDbRaw(): string | undefined {
  return process.env["USE_MOCK_DB"];
}

function parseUseMockDbFlag(): boolean {
  const raw = readUseMockDbRaw();
  if (raw === undefined || raw === "") return true;
  const v = raw
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim()
    .toLowerCase();
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  return true;
}

export function isMockDb(): boolean {
  const useMock = parseUseMockDbFlag();
  if (process.env["NODE_ENV"] === "development" && !useMock && !devWarnedSupabaseMode) {
    devWarnedSupabaseMode = true;
    console.warn(
      "[membership-engine] USE_MOCK_DB is off → mock disabled. Any route without a Supabase adapter will throw SUPABASE_ADAPTER_NOT_IMPLEMENTED. Set USE_MOCK_DB=true (or remove USE_MOCK_DB) to use the in-memory store.",
    );
  }
  return useMock;
}
