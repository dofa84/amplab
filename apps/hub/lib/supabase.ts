import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const authConfigured = () => !!process.env.SUPABASE_URL && !!process.env.SUPABASE_ANON_KEY;

export async function createServerSupabase() {
  const store = await cookies();
  return createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch { /* server component */ }
      },
    },
  });
}
