"use server";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase";

export async function signIn(form: FormData) {
  const sb = await createServerSupabase();
  const { error } = await sb.auth.signInWithPassword({
    email: String(form.get("email") ?? ""), password: String(form.get("password") ?? ""),
  });
  if (error) redirect("/login?error=invalid");
  redirect("/vendors");
}

export async function signOut() {
  const sb = await createServerSupabase();
  await sb.auth.signOut();
  redirect("/login");
}
