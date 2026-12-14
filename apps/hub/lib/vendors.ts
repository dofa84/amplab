import type { PoolClient } from "pg";
import { normalizeDomain, normalizeName } from "./normalize";

export const STATUSES = ["review", "contacting", "promising", "partner", "dropped"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = {
  review: "검토", contacting: "컨택 중", promising: "유망", partner: "협력 중", dropped: "보류/탈락",
};
export const METHODS = ["rest", "punchout", "edi", "file", "none", "unknown"] as const;
export const METHOD_LABEL: Record<string, string> = {
  rest: "REST API", punchout: "Punchout", edi: "EDI", file: "파일", none: "없음", unknown: "미확인",
};
export const ACCESS_LABEL: Record<string, string> = {
  public: "공개", partner: "파트너 계약", customer_account: "고객 계정 필요", unknown: "미확인",
};
export const CATEGORY_LABEL: Record<string, string> = {
  vision: "비전검사", raw_material: "원료", mro: "MRO", quality: "품질·검사", iot: "콜드체인/IoT",
  logistics: "물류", public_data: "공공데이터", other: "기타",
};
export const INDUSTRY_LABEL: Record<string, string> = { food: "식품", bio: "바이오", electronics: "전자/전기" };

export type VendorInput = {
  name: string; website?: string | null; industries?: string[]; categories?: string[];
  main_products?: string | null; known_customers?: string | null; integration_methods?: string[];
  access_condition?: string; source_url?: string | null;
};

export async function operatorTenantId(c: PoolClient): Promise<string> {
  const r = await c.query("select id from tenants where kind='operator' order by created_at limit 1");
  if (!r.rows[0]) throw new Error("operator tenant missing");
  return r.rows[0].id;
}

async function audit(c: PoolClient, tenant: string, actor: string, action: string, target: string) {
  await c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,$3,$4)", [tenant, actor, action, target]);
}

function clean(v: VendorInput) {
  const name = v.name?.trim();
  if (!name) throw new Error("업체명은 필수입니다");
  const methods = (v.integration_methods?.length ? v.integration_methods : ["unknown"]).filter((m) => (METHODS as readonly string[]).includes(m));
  return {
    name, website: v.website?.trim() || null, domain: normalizeDomain(v.website), nameNorm: normalizeName(name),
    industries: v.industries ?? [], categories: v.categories ?? [], main_products: v.main_products?.trim() || null,
    known_customers: v.known_customers?.trim() || null, methods: methods.length ? methods : ["unknown"],
    access: v.access_condition && v.access_condition in ACCESS_LABEL ? v.access_condition : "unknown",
  };
}

export async function createVendor(c: PoolClient, actor: string, v: VendorInput): Promise<string> {
  const x = clean(v);
  const t = await operatorTenantId(c);
  const r = await c.query(
    `insert into vendors(tenant_id,name,website,domain_norm,name_norm,industries,categories,main_products,known_customers,
       integration_methods,access_condition,source,verified,source_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'manual',true,$12) returning id`,
    [t, x.name, x.website, x.domain, x.nameNorm, x.industries, x.categories, x.main_products, x.known_customers,
     x.methods, x.access, v.source_url ?? null]);
  await audit(c, t, actor, "vendor.create", r.rows[0].id);
  return r.rows[0].id;
}

export async function updateVendor(c: PoolClient, actor: string, id: string, v: VendorInput & { verified?: boolean }) {
  const x = clean(v);
  const r = await c.query(
    `update vendors set name=$2, website=$3, domain_norm=$4, name_norm=$5, industries=$6, categories=$7, main_products=$8,
       known_customers=$9, integration_methods=$10, access_condition=$11, verified=coalesce($12, verified), updated_at=now()
     where id=$1 returning tenant_id`,
    [id, x.name, x.website, x.domain, x.nameNorm, x.industries, x.categories, x.main_products, x.known_customers,
     x.methods, x.access, v.verified ?? null]);
  if (!r.rows[0]) throw new Error("vendor not found");
  await audit(c, r.rows[0].tenant_id, actor, "vendor.update", id);
}

export async function changeVendorStatus(c: PoolClient, actor: string, id: string, to: Status) {
  if (!(STATUSES as readonly string[]).includes(to)) throw new Error("invalid status");
  const cur = (await c.query("select status, tenant_id from vendors where id=$1 for update", [id])).rows[0];
  if (!cur) throw new Error("vendor not found");
  if (cur.status === to) return;
  await c.query("update vendors set status=$2, updated_at=now() where id=$1", [id, to]);
  await c.query("insert into vendor_status_history(tenant_id,vendor_id,from_status,to_status,changed_by) values ($1,$2,$3,$4,$5)",
    [cur.tenant_id, id, cur.status, to, actor]);
  await audit(c, cur.tenant_id, actor, "vendor.status", id);
}

export async function addContact(c: PoolClient, vendorId: string, x: { name?: string; title?: string; email?: string; phone?: string; source_url?: string }) {
  await c.query(`insert into vendor_contacts(tenant_id,vendor_id,name,title,email,phone,source_url)
    select tenant_id, id, $2,$3,$4,$5,$6 from vendors where id=$1`,
    [vendorId, x.name || null, x.title || null, x.email || null, x.phone || null, x.source_url || null]);
}

export async function addContactLog(c: PoolClient, actor: string, vendorId: string,
  x: { method?: string; body: string; next_action?: string; next_action_due?: string }) {
  if (!x.body?.trim()) throw new Error("컨택 내용은 필수입니다");
  await c.query(`insert into contact_logs(tenant_id,vendor_id,method,author_email,body,next_action,next_action_due)
    select tenant_id, id, $2,$3,$4,$5,$6 from vendors where id=$1`,
    [vendorId, x.method || null, actor, x.body.trim(), x.next_action || null, x.next_action_due || null]);
}

export type VendorRow = {
  id: string; name: string; website: string | null; industries: string[]; categories: string[];
  main_products: string | null; known_customers: string | null; integration_methods: string[];
  access_condition: string; status: Status; source: string; verified: boolean; source_url: string | null; updated_at: Date;
};

export async function listVendors(c: PoolClient, f: { status?: string; q?: string; category?: string } = {}): Promise<VendorRow[]> {
  const r = await c.query(
    `select id,name,website,industries,categories,main_products,known_customers,integration_methods,access_condition,
            status,source,verified,source_url,updated_at
       from vendors
      where ($1::text is null or status=$1)
        and ($2::text is null or name ilike '%'||$2||'%' or main_products ilike '%'||$2||'%' or known_customers ilike '%'||$2||'%')
        and ($3::text is null or $3 = any(categories))
      order by updated_at desc`, [f.status || null, f.q || null, f.category || null]);
  return r.rows;
}

export async function getVendor(c: PoolClient, id: string) {
  const v = (await c.query("select * from vendors where id=$1", [id])).rows[0] as VendorRow | undefined;
  if (!v) return null;
  const [contacts, logs, history, discoveries] = await Promise.all([
    c.query("select * from vendor_contacts where vendor_id=$1 order by created_at", [id]),
    c.query("select * from contact_logs where vendor_id=$1 order by at desc", [id]),
    c.query("select * from vendor_status_history where vendor_id=$1 order by at desc", [id]),
    c.query("select * from vendor_discoveries where vendor_id=$1 order by found_at desc", [id]),
  ]);
  return { ...v, contacts: contacts.rows, logs: logs.rows, history: history.rows, discoveries: discoveries.rows };
}
