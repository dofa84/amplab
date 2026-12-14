import type { PoolClient } from "pg";
import { encryptSecret } from "./crypto";

export const STAGES = ["backlog", "dev", "done"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { backlog: "Backlog", dev: "Dev", done: "Done" };
export const CONN_STATUS_LABEL: Record<string, string> = { disconnected: "미연결", ok: "정상", error: "오류", paused: "중지" };

async function audit(c: PoolClient, tenant: string, actor: string, action: string, target: string) {
  await c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,$3,$4)", [tenant, actor, action, target]);
}

export type ApiRow = { id: string; vendor_id: string; name: string; description: string | null; doc_url: string | null;
  auth_type: string; data_kind: string | null; stage: Stage };

export async function listPartnerVendors(c: PoolClient) {
  const v = (await c.query("select id, name, website, main_products from vendors where status='partner' order by name")).rows;
  const apis = (await c.query(`select a.* from vendor_apis a join vendors v on v.id=a.vendor_id
    where v.status='partner' order by a.created_at`)).rows as ApiRow[];
  return v.map((x) => ({ ...x, apis: apis.filter((a) => a.vendor_id === x.id) })) as
    { id: string; name: string; website: string | null; main_products: string | null; apis: ApiRow[] }[];
}

export async function createVendorApi(c: PoolClient, actor: string, vendorId: string,
  x: { name: string; description?: string; doc_url?: string; auth_type?: string; data_kind?: string }): Promise<string> {
  const v = (await c.query("select tenant_id, status from vendors where id=$1", [vendorId])).rows[0];
  if (!v) throw new Error("vendor not found");
  if (v.status !== "partner") throw new Error("'협력 중' 상태 업체만 API를 등록할 수 있습니다");
  if (!x.name?.trim()) throw new Error("API 이름은 필수입니다");
  const auth = ["api_key", "oauth2", "basic", "other"].includes(x.auth_type ?? "") ? x.auth_type : "api_key";
  const id = (await c.query(`insert into vendor_apis(tenant_id,vendor_id,name,description,doc_url,auth_type,data_kind)
    values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [v.tenant_id, vendorId, x.name.trim(), x.description || null, x.doc_url || null, auth, x.data_kind || null])).rows[0].id;
  await audit(c, v.tenant_id, actor, "vendor_api.create", id);
  return id;
}

export async function moveVendorApiStage(c: PoolClient, actor: string, id: string, stage: Stage) {
  if (!(STAGES as readonly string[]).includes(stage)) throw new Error("invalid stage");
  const r = await c.query("update vendor_apis set stage=$2 where id=$1 returning tenant_id", [id, stage]);
  if (!r.rows[0]) throw new Error("api not found");
  await audit(c, r.rows[0].tenant_id, actor, "vendor_api.stage", id);
}

export async function createConnection(c: PoolClient, actor: string,
  x: { vendorApiId: string; factoryId: string; environment: "sandbox" | "prod" }): Promise<string> {
  const f = (await c.query("select tenant_id from factories where id=$1", [x.factoryId])).rows[0];
  if (!f) throw new Error("factory not found");
  const env = x.environment === "sandbox" ? "sandbox" : "prod";
  const id = (await c.query(`insert into connections(tenant_id,factory_id,vendor_api_id,environment)
    values ($1,$2,$3,$4) returning id`, [f.tenant_id, x.factoryId, x.vendorApiId, env])).rows[0].id;
  await audit(c, f.tenant_id, actor, "connection.create", id);
  return id;
}

export async function rotateCredentials(c: PoolClient, actor: string, connectionId: string,
  x: { apiKey: string; secret: string; expiresAt?: string | null }) {
  if (x.apiKey.length < 4 || x.secret.length < 4) throw new Error("키와 시크릿은 4자 이상이어야 합니다");
  const cn = (await c.query("select tenant_id from connections where id=$1", [connectionId])).rows[0];
  if (!cn) throw new Error("connection not found");
  await c.query(`insert into connection_credentials(connection_id,tenant_id,api_key_enc,secret_enc,last4_key,last4_secret,expires_at,rotated_at)
      values ($1,$2,$3,$4,$5,$6,$7,now())
    on conflict (connection_id) do update set api_key_enc=excluded.api_key_enc, secret_enc=excluded.secret_enc,
      last4_key=excluded.last4_key, last4_secret=excluded.last4_secret, expires_at=excluded.expires_at, rotated_at=now()`,
    [connectionId, cn.tenant_id, encryptSecret(x.apiKey), encryptSecret(x.secret), x.apiKey.slice(-4), x.secret.slice(-4), x.expiresAt || null]);
  await audit(c, cn.tenant_id, actor, "credential.rotate", connectionId);
}

export type ConnectionView = {
  id: string; tenant_name: string; factory_name: string; api_name: string; environment: string; status: string;
  simulated: boolean; last_received_at: Date | null; last_error: string | null;
  key_masked: string | null; secret_masked: string | null; expires_at: string | null; rotated_at: Date | null;
  calls_7d: { day: string; calls: number; failures: number }[];
};

/** Safe projection for the UI: never selects encrypted columns. */
export async function listConnections(c: PoolClient, vendorId: string): Promise<ConnectionView[]> {
  const rows = (await c.query(
    `select cn.id, t.name tenant_name, f.name factory_name, a.name api_name, cn.environment, cn.status, cn.simulated,
            cn.last_received_at, cn.last_error, cc.last4_key, cc.last4_secret, cc.expires_at::text, cc.rotated_at
       from connections cn join vendor_apis a on a.id=cn.vendor_api_id join factories f on f.id=cn.factory_id
       join tenants t on t.id=cn.tenant_id left join connection_credentials cc on cc.connection_id=cn.id
      where a.vendor_id=$1 order by cn.created_at`, [vendorId])).rows;
  const stats = (await c.query(
    `select l.connection_id, to_char(date_trunc('day', l.at at time zone 'Asia/Seoul'),'MM-DD') d,
            count(*)::int calls, count(*) filter (where not l.ok)::int failures
       from connection_call_logs l join connections cn on cn.id=l.connection_id join vendor_apis a on a.id=cn.vendor_api_id
      where a.vendor_id=$1 and l.at > now() - interval '7 days' group by 1,2 order by 2`, [vendorId])).rows;
  return rows.map((r) => ({
    id: r.id, tenant_name: r.tenant_name, factory_name: r.factory_name, api_name: r.api_name, environment: r.environment,
    status: r.status, simulated: r.simulated, last_received_at: r.last_received_at, last_error: r.last_error,
    key_masked: r.last4_key ? "••••" + r.last4_key : null, secret_masked: r.last4_secret ? "••••" + r.last4_secret : null,
    expires_at: r.expires_at, rotated_at: r.rotated_at,
    calls_7d: stats.filter((s) => s.connection_id === r.id).map((s) => ({ day: s.d, calls: s.calls, failures: s.failures })),
  }));
}
