import type { PoolClient } from "pg";
import { operatorTenantId } from "./vendors";

/** Twice a week: Monday and Thursday 09:00 KST. */
export const SCHEDULE = { days: [1, 4], hourKst: 9 } as const;
export const SCHEDULE_LABEL = "매주 월·목 09:00 (KST)";
export const SCHEDULE_CRON = "0 0 * * 1,4"; // UTC = 09:00 KST

const KST = 9 * 3600_000;

/** The next n scheduled run times strictly after `now`. */
export function nextRuns(now: Date, n = 2): Date[] {
  const out: Date[] = [];
  const k = new Date(now.getTime() + KST); // KST wall clock in UTC fields
  for (let i = 0; out.length < n && i < 30; i++) {
    const d = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + i, SCHEDULE.hourKst) - KST);
    const dow = new Date(d.getTime() + KST).getUTCDay();
    if ((SCHEDULE.days as readonly number[]).includes(dow) && d > now) out.push(d);
  }
  return out;
}

export type SourceRow = { id: string; name: string; kind: "template" | "site"; url_template: string; active: boolean; is_default: boolean };
export type KeywordRow = { id: string; keyword: string; active: boolean; last_run_at: Date | null; created_at: Date };

const GOOGLE = "https://www.google.com/search?q={q}";

export function searchUrl(template: string, q: string) {
  return template.replace("{q}", encodeURIComponent(q));
}

const audit = (c: PoolClient, t: string, actor: string, action: string, target: string) =>
  c.query("insert into audit_logs(tenant_id,actor,action,target) values ($1,$2,$3,$4)", [t, actor, action, target]);

export async function ensureDefaultSources(c: PoolClient) {
  const t = await operatorTenantId(c);
  await c.query(`insert into search_sources(tenant_id,name,kind,url_template,is_default) values ($1,'Google','template',$2,true)
    on conflict (tenant_id,name) do nothing`, [t, GOOGLE]);
}

export async function listSources(c: PoolClient): Promise<SourceRow[]> {
  return (await c.query("select id,name,kind,url_template,active,is_default from search_sources order by is_default desc, created_at")).rows;
}

/**
 * A URL containing {q} is used as the search URL as is. Any other site URL becomes a
 * Google search restricted to that site (site:host), since most sites have no stable search URL.
 */
export async function addSource(c: PoolClient, actor: string, x: { name: string; url: string }) {
  const name = x.name.trim();
  let raw = x.url.trim();
  if (!name) throw new Error("매체 이름은 필수입니다");
  if (!/^[a-z]+:\/\//i.test(raw)) raw = "https://" + raw;
  let u: URL;
  try { u = new URL(raw.replace("{q}", "Q")); } catch { throw new Error("올바른 URL이 아닙니다"); }
  if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".")) throw new Error("http(s) 사이트 주소를 입력하세요");
  const kind = raw.includes("{q}") ? "template" : "site";
  const template = kind === "template" ? raw : `https://www.google.com/search?q=${encodeURIComponent(`site:${u.hostname}`)}%20{q}`;
  const t = await operatorTenantId(c);
  const r = await c.query(`insert into search_sources(tenant_id,name,kind,url_template) values ($1,$2,$3,$4)
    on conflict (tenant_id,name) do nothing returning id`, [t, name, kind, template]);
  if (!r.rows[0]) throw new Error("같은 이름의 매체가 이미 있습니다");
  await audit(c, t, actor, "search_source.add", r.rows[0].id);
}

export async function toggleSource(c: PoolClient, id: string, actor: string) {
  const r = await c.query("update search_sources set active = not active where id=$1 returning tenant_id", [id]);
  if (r.rows[0]) await audit(c, r.rows[0].tenant_id, actor, "search_source.toggle", id);
}

export async function deleteSource(c: PoolClient, id: string, actor: string) {
  const s = (await c.query("select tenant_id,is_default from search_sources where id=$1", [id])).rows[0];
  if (!s) return;
  if (s.is_default) throw new Error("기본 매체(Google)는 삭제할 수 없습니다. 끄기만 가능합니다.");
  await c.query("delete from search_sources where id=$1", [id]);
  await audit(c, s.tenant_id, actor, "search_source.delete", id);
}

export async function listKeywords(c: PoolClient): Promise<KeywordRow[]> {
  return (await c.query("select id,keyword,active,last_run_at,created_at from search_keywords order by created_at, keyword")).rows;
}

export async function addKeyword(c: PoolClient, actor: string, keyword: string) {
  const k = keyword.trim().replace(/\s+/g, " ");
  if (!k) throw new Error("키워드를 입력하세요");
  if (k.length > 60) throw new Error("키워드는 60자 이내로 입력하세요");
  const t = await operatorTenantId(c);
  const r = await c.query(`insert into search_keywords(tenant_id,keyword) values ($1,$2)
    on conflict (tenant_id,keyword) do nothing returning id`, [t, k]);
  if (r.rows[0]) await audit(c, t, actor, "search_keyword.add", r.rows[0].id);
}

export async function toggleKeyword(c: PoolClient, id: string, actor: string) {
  const r = await c.query("update search_keywords set active = not active where id=$1 returning tenant_id", [id]);
  if (r.rows[0]) await audit(c, r.rows[0].tenant_id, actor, "search_keyword.toggle", id);
}

export async function deleteKeyword(c: PoolClient, id: string, actor: string) {
  const r = await c.query("delete from search_keywords where id=$1 returning tenant_id", [id]);
  if (r.rows[0]) await audit(c, r.rows[0].tenant_id, actor, "search_keyword.delete", id);
}

export async function listRuns(c: PoolClient, limit = 10) {
  return (await c.query("select id, started_at, finished_at, new_count, dup_count from search_runs order by started_at desc limit $1", [limit])).rows as
    { id: string; started_at: Date; finished_at: Date | null; new_count: number; dup_count: number }[];
}
