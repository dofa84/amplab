import { cache } from "react";
import { redirect } from "next/navigation";
import { withClaims } from "./db";
import { authConfigured, createServerSupabase } from "./supabase";

export type Operator = { email: string; role: "sales" | "admin" };

/** Signed-in operator, or redirect to /login. Without Supabase config, a dev operator is used outside production only. */
export const requireOperator = cache(async (): Promise<Operator> => {
  if (!authConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("Supabase auth is not configured");
    return { email: "dev@local", role: "admin" };
  }
  const sb = await createServerSupabase();
  // getClaims verifies the ES256 JWT locally (cached JWKS) instead of a round trip to the Auth server.
  const { data } = await sb.auth.getClaims();
  const email = data?.claims?.email as string | undefined;
  if (!email) redirect("/login");
  const r = await withClaims({ app_role: "service" }, (c) =>
    c.query("select role from operator_users where lower(email) = lower($1)", [email]));
  if (!r.rows[0]) redirect("/login?error=not_operator");
  return { email, role: r.rows[0].role };
});

/** Run queries as the operator (RLS operator policy). */
export async function asOperator<T>(fn: Parameters<typeof withClaims<T>>[1]): Promise<T> {
  const op = await requireOperator();
  return withClaims({ app_role: "operator", email: op.email }, fn);
}
