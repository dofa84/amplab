import type { PoolClient } from "pg";
import { encryptSecret, mask } from "./crypto";
import { AUTH_TYPES, type AuthType, type CredentialInput, type CredentialRow } from "./credentialTypes";
export { AUTH_TYPES, type AuthType, type CredentialInput, type CredentialRow };

const audit = (c: PoolClient, t: string, actor: string, action: string, target: string) =>
  c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,$3,$4)", [t, actor, action, target]);

function httpsOrNull(v: string | undefined, label: string) {
  const s = v?.trim();
  if (!s) return null;
  let u: URL;
  try { u = new URL(s); } catch { throw new Error(`${label}이(가) 올바른 URL이 아닙니다`); }
  if (u.protocol !== "https:") throw new Error(`${label}은(는) https 주소만 허용합니다`);
  return u.toString();
}

const dateOrNull = (v: string | undefined, label: string) => {
  const s = v?.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(+new Date(s))) throw new Error(`${label} 날짜 형식이 올바르지 않습니다`);
  return s;
};

export async function addCredential(c: PoolClient, actor: string, customerId: string, x: CredentialInput) {
  const vendor = x.vendor_name?.trim();
  if (!vendor) throw new Error("대상 벤더/시스템을 입력하세요");
  if (!(x.auth_type in AUTH_TYPES)) throw new Error("인증 방식을 고르세요");
  const at = AUTH_TYPES[x.auth_type as AuthType];
  const key = x.key?.trim(), secret = x.secret?.trim();
  if (!key) throw new Error(`${at.keyLabel}를 입력하세요`);
  if (at.secretLabel && !secret) throw new Error(`${at.secretLabel}를 입력하세요`);
  const consent = dateOrNull(x.consent_at, "고객 동의일");
  if (!consent) throw new Error("고객 동의일은 필수입니다 (고객 계정으로 데이터를 받으려면 동의 기록이 있어야 합니다)");
  const base = httpsOrNull(x.base_url, "Base URL");
  const token = httpsOrNull(x.token_url, "Token URL");
  if (at.token && !token) throw new Error("OAuth2는 Token URL이 필요합니다");
  const env = x.environment === "sandbox" ? "sandbox" : "prod";
  const r = await c.query(`insert into customer_credentials(tenant_id,customer_id,vendor_name,environment,auth_type,base_url,token_url,scopes,
      key_enc,key_masked,secret_enc,secret_masked,expires_at,consent_at,consent_by,memo,created_by)
    select tenant_id, id, $2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16 from customers where id=$1 returning id, tenant_id`,
    [customerId, vendor, env, x.auth_type, base, token, x.scopes?.trim() || null,
     encryptSecret(key), mask(key), at.secretLabel ? encryptSecret(secret!) : null, at.secretLabel ? mask(secret!) : null,
     dateOrNull(x.expires_at, "만료일"), consent, x.consent_by?.trim() || null, x.memo?.trim() || null, actor]);
  if (!r.rows[0]) throw new Error("고객사를 찾을 수 없습니다");
  await audit(c, r.rows[0].tenant_id, actor, "customer.credential_add", r.rows[0].id);
}

/** Masked view only: ciphertext columns are never selected. */
export async function listCredentials(c: PoolClient, customerId: string, now = new Date()): Promise<CredentialRow[]> {
  const rows = (await c.query(`select id, vendor_name, environment, auth_type, base_url, token_url, scopes, key_masked, secret_masked,
      expires_at, consent_at, consent_by, memo, status, created_by, created_at, rotated_at, revoked_at
    from customer_credentials where customer_id=$1 order by status, vendor_name, created_at`, [customerId])).rows;
  const soon = now.getTime() + 30 * 86400_000;
  return rows.map((r) => {
    const e = r.expires_at ? new Date(r.expires_at).getTime() : null;
    return { ...r, expiry: e === null ? "none" : e < now.getTime() ? "expired" : e <= soon ? "expiring" : "ok" };
  });
}

export async function rotateCredential(c: PoolClient, actor: string, id: string, x: { key?: string; secret?: string; expires_at?: string }) {
  const cur = (await c.query("select tenant_id, auth_type, status from customer_credentials where id=$1", [id])).rows[0];
  if (!cur) throw new Error("키를 찾을 수 없습니다");
  if (cur.status === "revoked") throw new Error("폐기된 키는 교체할 수 없습니다. 새로 등록하세요.");
  const at = AUTH_TYPES[cur.auth_type as AuthType];
  const key = x.key?.trim(), secret = x.secret?.trim();
  if (!key) throw new Error(`새 ${at.keyLabel}를 입력하세요`);
  if (at.secretLabel && !secret) throw new Error(`새 ${at.secretLabel}를 입력하세요`);
  await c.query(`update customer_credentials set key_enc=$2, key_masked=$3, secret_enc=$4, secret_masked=$5,
      expires_at=coalesce($6::date, expires_at), rotated_at=now() where id=$1`,
    [id, encryptSecret(key), mask(key), at.secretLabel ? encryptSecret(secret!) : null, at.secretLabel ? mask(secret!) : null,
     dateOrNull(x.expires_at, "만료일")]);
  await audit(c, cur.tenant_id, actor, "customer.credential_rotate", id);
}

export async function revokeCredential(c: PoolClient, actor: string, id: string) {
  const r = await c.query("update customer_credentials set status='revoked', revoked_at=now() where id=$1 and status='active' returning tenant_id", [id]);
  if (r.rows[0]) await audit(c, r.rows[0].tenant_id, actor, "customer.credential_revoke", id);
}
