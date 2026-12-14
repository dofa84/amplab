import { Client, Pool, type PoolClient } from "pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

export type Claims = { app_role: "operator" | "api_key" | "service"; tenant_id?: string; email?: string };

/** Cloudflare Workers cannot reuse a socket across requests, so there we open one connection per call. */
const onWorkers = () => typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

async function acquire(): Promise<{ c: PoolClient; done: () => Promise<void> }> {
  if (!onWorkers()) {
    const c = await pool.connect();
    return { c, done: async () => c.release() };
  }
  // Hyperdrive terminates TLS to Supabase and pools connections; a direct TLS socket from Workers to the pooler fails.
  const hd = (getCloudflareContext().env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE;
  const c = new Client({ connectionString: hd?.connectionString ?? process.env.DATABASE_URL });
  await c.connect();
  return { c: c as unknown as PoolClient, done: () => c.end() };
}

/**
 * Run fn inside a transaction whose identity is set the way Supabase sets it,
 * so RLS policies decide what the operator / API key may see.
 */
export async function withClaims<T>(claims: Claims, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const { c, done } = await acquire();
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
    await done().catch(() => {});
  }
}
