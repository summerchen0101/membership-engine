-- Service-role RPC: resolve auth.users.id by email (checkout when profile row missing)
CREATE OR REPLACE FUNCTION public.lookup_auth_user_id_by_email(search_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT id
  FROM auth.users
  WHERE lower(btrim(email::text)) = lower(btrim(search_email))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.lookup_auth_user_id_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_auth_user_id_by_email(text) TO service_role;
