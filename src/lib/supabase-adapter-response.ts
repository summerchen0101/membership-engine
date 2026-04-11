import { NextResponse } from "next/server";

/** 501 when services throw SUPABASE_ADAPTER_NOT_IMPLEMENTED. */
export function supabaseAdapterNotImplementedResponse(): NextResponse {
  const body: Record<string, unknown> = {
    error: "Supabase adapter not implemented",
  };
  if (process.env["NODE_ENV"] === "development") {
    body.debug = {
      note: "This route is still wired to a placeholder response. Replace it with a real Supabase adapter.",
    };
  }
  return NextResponse.json(body, { status: 501 });
}
