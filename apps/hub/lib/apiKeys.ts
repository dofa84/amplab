import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { withClaims } from "./db";

export type Scope = "read:master" | "read:inspection";
const hash = (k: string) => createHash("sha256").update(k).digest("hex");

export const SCOPES: Scope[] = ["read:master", "read:inspection"];

/** Inserts a key with the given client; the plaintext is returned once and never stored. */
export async function insertApiKey(c: PoolClient, tenantId: string, name: string, scopes: Scope[]) {
  const plaintext = "amp_live_" + randomBytes(16).toString("hex");
  const r = await c.query("insert into api_keys(tenant_id,name,prefix,key_hash,scopes) values ($1,$2,$3,$4,$5) returning id",
    [tenantId, name, plaintext.slice(0, 13), hash(plaintext), scopes]);
  return { id: r.rows[0].id as string, plaintext };
}

export async function issueApiKey(tenantId: string, name: string, scopes: Scope[]) {
  return withClaims({ app_role: "service" }, (c) => insertApiKey(c, tenantId, name, scopes));
}

/** Verifies a key, counts the call and, given an endpoint, logs it — all in one round trip. */
export async function verifyApiKey(plaintext: string, endpoint?: string): Promise<{ id: string; tenantId: string; scopes: Scope[] } | null> {
  const r = await withClaims({ app_role: "service" }, (c) =>
    c.query(`with k as (
               update api_keys set call_count = call_count + 1, last_used_at = now()
               where key_hash = $1 and revoked_at is null returning id, tenant_id, scopes),
             l as (insert into api_call_logs(api_key_id, tenant_id, endpoint) select id, tenant_id, $2 from k where $2::text is not null)
             select id, tenant_id, scopes from k`, [hash(plaintext), endpoint ?? null]));
  const row = r.rows[0];
  return row ? { id: row.id, tenantId: row.tenant_id, scopes: row.scopes } : null;
}
