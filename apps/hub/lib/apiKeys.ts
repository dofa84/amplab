import { createHash, randomBytes } from "node:crypto";
import { withClaims } from "./db";

export type Scope = "read:master" | "read:inspection";
const hash = (k: string) => createHash("sha256").update(k).digest("hex");

export async function issueApiKey(tenantId: string, name: string, scopes: Scope[]) {
  const plaintext = "amp_live_" + randomBytes(16).toString("hex");
  const r = await withClaims({ app_role: "service" }, (c) =>
    c.query("insert into api_keys(tenant_id,name,prefix,key_hash,scopes) values ($1,$2,$3,$4,$5) returning id",
      [tenantId, name, plaintext.slice(0, 13), hash(plaintext), scopes]));
  return { id: r.rows[0].id as string, plaintext };
}

export async function verifyApiKey(plaintext: string): Promise<{ id: string; tenantId: string; scopes: Scope[] } | null> {
  const r = await withClaims({ app_role: "service" }, (c) =>
    c.query(`update api_keys set call_count = call_count + 1, last_used_at = now()
             where key_hash = $1 and revoked_at is null returning id, tenant_id, scopes`, [hash(plaintext)]));
  const row = r.rows[0];
  return row ? { id: row.id, tenantId: row.tenant_id, scopes: row.scopes } : null;
}
