import { adminListPendingShipments } from "@/services/admin.service";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    return NextResponse.json({ shipments: adminListPendingShipments() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return NextResponse.json({ error: msg }, { status: 501 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
