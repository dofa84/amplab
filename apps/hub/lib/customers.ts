import type { PoolClient } from "pg";
import { normalizeName } from "./normalize";
import { operatorTenantId, type Status } from "./vendors";

/** Funnel order: Marketing Qualified → Sales Accepted → Sales Qualified, then the outcome. */
export const STAGES = ["mql", "sal", "sql", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { mql: "MQL", sal: "SAL", sql: "SQL", won: "계약", lost: "보류/이탈" };
export const STAGE_DESC: Record<Stage, string> = {
  mql: "관심 확인 (문의·자료 요청·세미나 참석)",
  sal: "영업 수용 (담당 영업이 컨택 시작)",
  sql: "영업 검증 (니즈·예산·일정 확인, 제안 단계)",
  won: "계약 완료",
  lost: "보류 또는 이탈",
};
export const LOG_METHODS: Record<string, string> = { email: "이메일", call: "전화", meeting: "미팅", other: "기타" };

export type CustomerInput = { name: string; website?: string | null; main_items?: string | null };
export type ContactInput = { name?: string; title?: string; email?: string; phone?: string };
export type VendorMatch = { kind: "exact" | "partial"; vendor_id: string; name: string; status: Status };

const MIN_PARTIAL = 4;

const audit = (c: PoolClient, t: string, actor: string, action: string, target: string) =>
  c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,$3,$4)", [t, actor, action, target]);

function clean(x: CustomerInput) {
  const name = x.name?.trim();
  if (!name) throw new Error("고객사명은 필수입니다");
  return { name, norm: normalizeName(name), website: x.website?.trim() || null, items: x.main_items?.trim() || null };
}

async function assertUnique(c: PoolClient, t: string, norm: string, exceptId?: string) {
  const r = await c.query("select name from customers where tenant_id=$1 and name_norm=$2 and id is distinct from $3", [t, norm, exceptId ?? null]);
  if (r.rows[0]) throw new Error(`이미 등록된 고객사입니다: ${r.rows[0].name}`);
}

export async function createCustomer(c: PoolClient, actor: string, x: CustomerInput): Promise<string> {
  const v = clean(x);
  const t = await operatorTenantId(c);
  await assertUnique(c, t, v.norm);
  const id = (await c.query(`insert into customers(tenant_id,name,name_norm,website,main_items) values ($1,$2,$3,$4,$5) returning id`,
    [t, v.name, v.norm, v.website, v.items])).rows[0].id;
  await c.query("insert into customer_stage_history(tenant_id,customer_id,from_stage,to_stage,changed_by) values ($1,$2,null,'mql',$3)", [t, id, actor]);
  await audit(c, t, actor, "customer.create", id);
  return id;
}

export async function updateCustomer(c: PoolClient, actor: string, id: string, x: CustomerInput) {
  const v = clean(x);
  const t = await operatorTenantId(c);
  await assertUnique(c, t, v.norm, id);
  const r = await c.query(`update customers set name=$2, name_norm=$3, website=$4, main_items=$5, updated_at=now() where id=$1 returning id`,
    [id, v.name, v.norm, v.website, v.items]);
  if (!r.rows[0]) throw new Error("고객사를 찾을 수 없습니다");
  await audit(c, t, actor, "customer.update", id);
}

export async function changeCustomerStage(c: PoolClient, actor: string, id: string, to: Stage) {
  if (!(STAGES as readonly string[]).includes(to)) throw new Error("알 수 없는 단계입니다");
  const cur = (await c.query("select tenant_id, stage from customers where id=$1", [id])).rows[0];
  if (!cur) throw new Error("고객사를 찾을 수 없습니다");
  if (cur.stage === to) return;
  await c.query("update customers set stage=$2, updated_at=now() where id=$1", [id, to]);
  await c.query("insert into customer_stage_history(tenant_id,customer_id,from_stage,to_stage,changed_by) values ($1,$2,$3,$4,$5)",
    [cur.tenant_id, id, cur.stage, to, actor]);
  await audit(c, cur.tenant_id, actor, "customer.stage", id);
}

/** Key contacts are two fixed slots; saving a slot with every field empty clears it. */
export async function setCustomerContact(c: PoolClient, id: string, slot: 1 | 2, x: ContactInput) {
  if (slot !== 1 && slot !== 2) throw new Error("담당자는 2명까지입니다");
  const f = { name: x.name?.trim() || null, title: x.title?.trim() || null, email: x.email?.trim() || null, phone: x.phone?.trim() || null };
  if (!Object.values(f).some(Boolean)) {
    await c.query("delete from customer_contacts where customer_id=$1 and slot=$2", [id, slot]);
    return;
  }
  await c.query(`insert into customer_contacts(tenant_id,customer_id,slot,name,title,email,phone)
      select tenant_id, id, $2, $3, $4, $5, $6 from customers where id=$1
    on conflict (customer_id, slot) do update set name=excluded.name, title=excluded.title, email=excluded.email, phone=excluded.phone`,
    [id, slot, f.name, f.title, f.email, f.phone]);
}

export async function addCustomerLog(c: PoolClient, actor: string, id: string,
  x: { method?: string; body: string; next_action?: string; next_action_due?: string }) {
  const body = x.body?.trim();
  if (!body) throw new Error("컨택 내용은 필수입니다");
  const method = x.method && x.method in LOG_METHODS ? x.method : "other";
  await c.query(`insert into customer_logs(tenant_id,customer_id,method,body,next_action,next_action_due,author_email)
    select tenant_id, id, $2, $3, $4, $5, $6 from customers where id=$1`,
    [id, method, body, x.next_action?.trim() || null, x.next_action_due || null, actor]);
  await c.query("update customers set updated_at=now() where id=$1", [id]);
}

export async function addCustomerVendor(c: PoolClient, actor: string, id: string, vendorName: string) {
  const name = vendorName.trim();
  if (!name) throw new Error("벤더명을 입력하세요");
  const r = await c.query(`insert into customer_vendors(tenant_id,customer_id,vendor_name) select tenant_id, id, $2 from customers where id=$1
    on conflict (customer_id, vendor_name) do nothing returning tenant_id`, [id, name]);
  if (r.rows[0]) await audit(c, r.rows[0].tenant_id, actor, "customer.vendor_add", id);
}

export async function removeCustomerVendor(c: PoolClient, actor: string, linkId: string) {
  const r = await c.query("delete from customer_vendors where id=$1 returning tenant_id, customer_id", [linkId]);
  if (r.rows[0]) await audit(c, r.rows[0].tenant_id, actor, "customer.vendor_remove", r.rows[0].customer_id);
}

type VendorLite = { id: string; name: string; status: Status; norm: string };

/** Exact = same normalized name; partial = one contains the other and the shorter is ≥ 4 chars (avoids "LG" matching everything). */
export function matchVendor(name: string, vendors: VendorLite[]): VendorMatch | null {
  const n = normalizeName(name);
  const exact = vendors.find((v) => v.norm === n);
  if (exact) return { kind: "exact", vendor_id: exact.id, name: exact.name, status: exact.status };
  const part = vendors.find((v) => {
    const [s, l] = v.norm.length <= n.length ? [v.norm, n] : [n, v.norm];
    return s.length >= MIN_PARTIAL && l.includes(s);
  });
  return part ? { kind: "partial", vendor_id: part.id, name: part.name, status: part.status } : null;
}

async function vendorIndex(c: PoolClient): Promise<VendorLite[]> {
  return (await c.query("select id, name, status from vendors")).rows.map((v) => ({ ...v, norm: normalizeName(v.name) }));
}

export async function getCustomer(c: PoolClient, id: string) {
  const cu = (await c.query("select id, name, website, stage, main_items, created_at, updated_at from customers where id=$1", [id])).rows[0] as
    { id: string; name: string; website: string | null; stage: Stage; main_items: string | null; created_at: Date; updated_at: Date } | undefined;
  if (!cu) return null;
  const contacts = (await c.query("select slot, name, title, email, phone from customer_contacts where customer_id=$1 order by slot", [id])).rows as
    { slot: number; name: string | null; title: string | null; email: string | null; phone: string | null }[];
  const logs = (await c.query("select id, at, method, body, next_action, next_action_due, author_email from customer_logs where customer_id=$1 order by at desc, id", [id])).rows as
    { id: string; at: Date; method: string; body: string; next_action: string | null; next_action_due: Date | null; author_email: string }[];
  const history = (await c.query("select id, from_stage, to_stage, changed_by, at from customer_stage_history where customer_id=$1 and from_stage is not null order by id desc", [id])).rows as
    { id: string; from_stage: string; to_stage: string; changed_by: string; at: Date }[];
  const links = (await c.query("select id, vendor_name from customer_vendors where customer_id=$1 order by created_at, vendor_name", [id])).rows as { id: string; vendor_name: string }[];
  const vendors = await vendorIndex(c);
  return {
    ...cu, stage: cu.stage as Stage, contacts, logs, history,
    vendors: links.map((l) => ({ id: l.id, vendor_name: l.vendor_name, match: matchVendor(l.vendor_name, vendors) })),
  };
}

export async function listCustomers(c: PoolClient, f: { stage?: string; q?: string }) {
  const rows = (await c.query(`
    select cu.id, cu.name, cu.stage, cu.main_items, cu.updated_at,
      (select name from customer_contacts where customer_id=cu.id and slot=1) contact1,
      (select name from customer_contacts where customer_id=cu.id and slot=2) contact2,
      (select max(at) from customer_logs where customer_id=cu.id) last_log_at,
      coalesce((select array_agg(vendor_name order by created_at) from customer_vendors where customer_id=cu.id), '{}') vendor_names
    from customers cu
    where ($1::text is null or cu.stage = $1)
      and ($2::text is null or cu.name ilike '%'||$2||'%' or cu.main_items ilike '%'||$2||'%')
    order by cu.updated_at desc`, [f.stage || null, f.q?.trim() || null])).rows as {
      id: string; name: string; stage: Stage; main_items: string | null; updated_at: Date;
      contact1: string | null; contact2: string | null; last_log_at: Date | null; vendor_names: string[] }[];
  const vendors = await vendorIndex(c);
  return rows.map((r) => {
    const matches = r.vendor_names.map((n) => matchVendor(n, vendors)).filter((m): m is VendorMatch => !!m);
    return { ...r, vendor_count: r.vendor_names.length, matched_count: matches.length, matches };
  });
}

/** Customers whose vendor list matches this vendor (shared customers), exact matches first. */
export async function customersForVendor(c: PoolClient, vendorId: string) {
  const v = (await c.query("select id, name, status from vendors where id=$1", [vendorId])).rows[0];
  if (!v) return [];
  const idx = [{ ...v, norm: normalizeName(v.name) }];
  const links = (await c.query(`select cv.vendor_name, cu.id, cu.name, cu.stage, cu.main_items
    from customer_vendors cv join customers cu on cu.id = cv.customer_id`)).rows as
    { vendor_name: string; id: string; name: string; stage: Stage; main_items: string | null }[];
  const best = new Map<string, { id: string; name: string; stage: Stage; main_items: string | null; kind: "exact" | "partial"; as: string }>();
  for (const l of links) {
    const m = matchVendor(l.vendor_name, idx);
    if (!m) continue;
    const prev = best.get(l.id);
    if (!prev || (prev.kind === "partial" && m.kind === "exact")) {
      best.set(l.id, { id: l.id, name: l.name, stage: l.stage, main_items: l.main_items, kind: m.kind, as: l.vendor_name });
    }
  }
  return [...best.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "ko") : a.kind === "exact" ? -1 : 1));
}
