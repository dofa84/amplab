import { Pool, type PoolClient } from "pg";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

export type Claims = { app_role: "operator" | "api_key" | "service"; tenant_id?: string; email?: string };

/**
 * Run fn inside a transaction whose identity is set the way Supabase sets it,
 * so RLS policies decide what the operator / API key may see.
 */
export async function withClaims<T>(claims: Claims, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(claims.app_role === "service" ? "set local role service_role" : "set local role authenticated");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
