export function isMockDb(): boolean {
  const explicit = process.env.USE_MOCK_DB;
  if (explicit === "false") return false;
  if (explicit === "true") return true;
  return !process.env.NEXT_PUBLIC_SUPABASE_URL;
}
