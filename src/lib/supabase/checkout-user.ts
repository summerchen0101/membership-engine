import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { nowIso } from "@/lib/time";

/**
 * Ensures `public.users` (+ `user_credits`) row exists for checkout.
 * Creates `auth.users` via Admin API when needed; links existing auth user by email via RPC `lookup_auth_user_id_by_email`.
 */
export async function ensureCheckoutUserProfile(input: {
  name: string;
  phone: string;
  email: string;
  address?: string;
}): Promise<string> {
  const supabase = createServiceRoleClient();
  const emailNorm = input.email.trim().toLowerCase();
  const t = nowIso();

  const { data: byProfile, error: e1 } = await supabase
    .from("users")
    .select("id")
    .ilike("email", input.email.trim())
    .maybeSingle();
  if (e1) throw new Error(e1.message);
  if (byProfile?.id) {
    const updates: Record<string, unknown> = {
      display_name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      updated_at: t,
    };
    if (input.address?.trim()) updates.address = input.address.trim();
    const { error: upErr } = await supabase
      .from("users")
      .update(updates)
      .eq("id", byProfile.id);
    if (upErr) throw new Error(upErr.message);
    return byProfile.id;
  }

  const { data: authIdRaw, error: rpcErr } = await supabase.rpc("lookup_auth_user_id_by_email", {
    search_email: input.email.trim(),
  });
  if (rpcErr && !rpcErr.message?.includes("function") && !rpcErr.message?.includes("does not exist")) {
    throw new Error(rpcErr.message);
  }
  const authId = typeof authIdRaw === "string" ? authIdRaw : null;

  if (authId) {
    const { error: upErr } = await supabase.from("users").upsert(
      {
        id: authId,
        email: input.email.trim(),
        display_name: input.name.trim(),
        phone: input.phone.trim(),
        address: input.address?.trim() || null,
        updated_at: t,
        created_at: t,
      },
      { onConflict: "id" },
    );
    if (upErr) throw new Error(upErr.message);

    const { data: cr } = await supabase.from("user_credits").select("user_id").eq("user_id", authId).maybeSingle();
    if (!cr) {
      const { error: cErr } = await supabase
        .from("user_credits")
        .insert({ user_id: authId, balance_cents: 0, updated_at: t });
      if (cErr) throw new Error(cErr.message);
    }
    return authId;
  }

  const password = `${crypto.randomUUID()}Aa1!@#`;
  const { data: created, error: authErr } = await supabase.auth.admin.createUser({
    email: emailNorm,
    password,
    email_confirm: true,
    user_metadata: { display_name: input.name.trim() },
  });
  if (authErr || !created.user) {
    throw new Error(authErr?.message ?? "AUTH_CREATE_FAILED");
  }

  const uid = created.user.id;
  const { error: insU } = await supabase.from("users").insert({
    id: uid,
    email: input.email.trim(),
    display_name: input.name.trim(),
    phone: input.phone.trim(),
    address: input.address?.trim() || null,
    created_at: t,
    updated_at: t,
  });
  if (insU) throw new Error(insU.message);

  const { error: insC } = await supabase.from("user_credits").insert({
    user_id: uid,
    balance_cents: 0,
    updated_at: t,
  });
  if (insC) throw new Error(insC.message);

  return uid;
}
