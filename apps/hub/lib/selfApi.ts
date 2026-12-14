import type { PoolClient } from "pg";
import { insertApiKey, SCOPES, type Scope } from "./apiKeys";

export type ApiKeyRow = {
  id: string; name: string; prefix: string; scopes: Scope[]; tenant_id: string; tenant_name: string;
  call_count: number; last_used_at: Date | null; created_at: Date; revoked_at: Date | null;
  calls_7d: { day: string; calls: number }[];
};

/** All self-API keys with usage; the hash is never selected. */
export async function listApiKeys(c: PoolClient): Promise<ApiKeyRow[]> {
  const r = await c.query(`
    select k.id, k.name, k.prefix, k.scopes, k.tenant_id, t.name tenant_name, k.call_count::int call_count,
           k.last_used_at, k.created_at, k.revoked_at,
           coalesce((select json_agg(json_build_object('day', d.day, 'calls', d.calls) order by d.day)
             from (select to_char(l.created_at at time zone 'Asia/Seoul', 'MM-DD') as day, count(*)::int as calls
                   from api_call_logs l where l.api_key_id = k.id and l.created_at > now() - interval '7 days'
                   group by 1) d), '[]') calls_7d
    from api_keys k join tenants t on t.id = k.tenant_id
    order by k.revoked_at nulls first, k.created_at desc`);
  return r.rows;
}

export async function issueKeyAsOperator(c: PoolClient, x: { tenantId: string; name: string; scopes: string[]; actor: string }) {
  const name = x.name.trim();
  const scopes = x.scopes.filter((s): s is Scope => (SCOPES as string[]).includes(s));
  if (!name) throw new Error("키 이름은 필수입니다");
  if (scopes.length === 0) throw new Error("권한 범위를 하나 이상 고르세요");
  const k = await insertApiKey(c, x.tenantId, name, scopes);
  await c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,'api_key.issue',$3)", [x.tenantId, x.actor, k.id]);
  return k;
}

export async function revokeApiKey(c: PoolClient, id: string, actor: string) {
  const r = await c.query("update api_keys set revoked_at = now() where id = $1 and revoked_at is null returning tenant_id", [id]);
  if (r.rows[0]) await c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,'api_key.revoke',$3)", [r.rows[0].tenant_id, actor, id]);
}

export async function recentApiCalls(c: PoolClient, limit = 20) {
  const r = await c.query(`select l.id, l.endpoint, l.created_at, k.name key_name, k.prefix
    from api_call_logs l join api_keys k on k.id = l.api_key_id order by l.created_at desc, l.id desc limit $1`, [limit]);
  return r.rows as { id: string; endpoint: string; created_at: Date; key_name: string; prefix: string }[];
}
