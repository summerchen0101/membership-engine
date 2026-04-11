import { isMockDb } from "@/lib/env";
import { NextResponse } from "next/server";

/**
 * Local debug: how the server resolves mock vs Supabase mode.
 * Disabled in production (`NODE_ENV !== "development"`).
 *
 * curl -s http://localhost:3000/api/dev/db-mode | jq
 */
export async function GET() {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }

  return NextResponse.json({
    isMockDb: isMockDb(),
    /** Raw env string (undefined = unset → mock on). */
    USE_MOCK_DB: process.env["USE_MOCK_DB"] ?? null,
    NEXT_PUBLIC_SUPABASE_URL_set: Boolean(process.env["NEXT_PUBLIC_SUPABASE_URL"]),
    hint:
      isMockDb()
        ? "OK: mock store — subscription/admin pages should work."
        : "Mock is OFF: set USE_MOCK_DB=true in .env, check .env.local overrides, restart yarn dev.",
  });
}
