import { isMockDb } from "@/lib/env";
import { NextResponse } from "next/server";

/** 501 when services throw SUPABASE_ADAPTER_NOT_IMPLEMENTED (mock disabled, adapter missing). */
export function supabaseAdapterNotImplementedResponse(): NextResponse {
  const body: Record<string, unknown> = {
    error: "Set USE_MOCK_DB=true or implement Supabase adapter",
  };
  if (process.env["NODE_ENV"] === "development") {
    const raw = process.env["USE_MOCK_DB"];
    body.debug = {
      USE_MOCK_DB: raw === undefined ? null : raw,
      USE_MOCK_DB_length: raw?.length ?? 0,
      isMockDb: isMockDb(),
      note: "Restart `yarn dev` after editing .env. If you use `next start`, run `next build` again so env is picked up.",
    };
  }
  return NextResponse.json(body, { status: 501 });
}
