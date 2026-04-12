import { validateCheckoutFieldsServer } from "@/lib/checkout-validation";
import { supabaseAdapterNotImplementedResponse } from "@/lib/supabase-adapter-response";
import { checkoutCreateSubscription, createSubscription } from "@/services/subscription.service";
import type { PostSubscriptionBody, PostSubscriptionResponse } from "@/types/api";
import { isCheckoutSubscriptionBody } from "@/types/api";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  let body: PostSubscriptionBody;
  try {
    body = (await req.json()) as PostSubscriptionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body?.plan_id) {
    return NextResponse.json({ error: "plan_id is required" }, { status: 400 });
  }

  try {
    if (isCheckoutSubscriptionBody(body)) {
      const err = validateCheckoutFieldsServer({
        plan_id: body.plan_id,
        name: body.name,
        phone: body.phone,
        email: body.email,
        address: body.address,
        delivery_method: body.delivery_method,
      });
      if (err) {
        return NextResponse.json({ error: err }, { status: 400 });
      }
      const sub = await checkoutCreateSubscription({
        plan_id: body.plan_id.trim(),
        name: body.name.trim(),
        phone: body.phone.trim(),
        email: body.email.trim(),
        address: body.address?.trim(),
        delivery_method: body.delivery_method,
        cvs_subtype: body.cvs_subtype,
        next_billing_at: body.next_billing_at,
      });
      const res: PostSubscriptionResponse = { subscription_id: sub.id };
      return NextResponse.json(res, { status: 201 });
    }

    if (!("user_id" in body) || !body.user_id) {
      return NextResponse.json(
        { error: "Provide checkout fields (name, email, phone, delivery_method) or user_id" },
        { status: 400 },
      );
    }

    const sub = await createSubscription({
      user_id: body.user_id,
      plan_id: body.plan_id,
      next_billing_at: body.next_billing_at,
    });
    const res: PostSubscriptionResponse = { subscription_id: sub.id };
    return NextResponse.json(res, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "UNKNOWN";
    if (msg === "PLAN_NOT_FOUND" || msg === "USER_NOT_FOUND") {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (msg === "SUPABASE_ADAPTER_NOT_IMPLEMENTED") {
      return supabaseAdapterNotImplementedResponse();
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
