import { createBrowserClient } from "@supabase/ssr";
import { requireSupabaseEnv } from "./env";

/** Browser client acting as the signed-in user (session cookie). Used only for direct file uploads. */
export function createBrowserSupabase() {
  const { url, key } = requireSupabaseEnv();
  return createBrowserClient(url, key);
}
