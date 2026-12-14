import { withClaims } from "./db";

export type GroupBy = "hour" | "day" | "line" | "product";
export type Category = "packaging" | "foreign" | "process" | "other";
export type TypeRow = { code: string; name_ko: string; category: string; count: number; rate: number | null };
export type GroupRow = { key: string; label: string; inspected: number; defects: number; defect_rate: number | null;
  by_category: Record<Category, number> };
export type SummaryResult = {
  simulated: boolean; from: string; to: string; timezone: "Asia/Seoul";
  totals: { inspected: number; defects: number; defect_rate: number | null;
    by_category: Record<Category, { count: number; rate: number | null }> };
  by_type: TypeRow[]; top: TypeRow[]; groups?: GroupRow[];
};

const CATS: Category[] = ["packaging", "foreign", "process", "other"];
export const rate = (n: number, d: number) => (d > 0 ? Number((n / d).toFixed(6)) : null);

const KST_OFFSET = 9 * 3600_000;
/** Monday 00:00 KST of the week containing `now`, through `now`. */
export function thisWeekKst(now = new Date()): { from: Date; to: Date } {
  const k = new Date(now.getTime() + KST_OFFSET);
  const dow = (k.getUTCDay() + 6) % 7; // Monday = 0
  const mondayKst = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - dow);
  return { from: new Date(mondayKst - KST_OFFSET), to: now };
}

const GROUP_SQL: Record<GroupBy, { key: string; label: string; join: string }> = {
  hour: { key: "to_char(date_trunc('hour', s.period_start at time zone 'Asia/Seoul'), 'YYYY-MM-DD\"T\"HH24:00')", label: "", join: "" },
  day: { key: "to_char(date_trunc('day', s.period_start at time zone 'Asia/Seoul'), 'YYYY-MM-DD')", label: "", join: "" },
  line: { key: "s.line_id::text", label: "l.name", join: "join lines l on l.id = s.line_id" },
  product: { key: "s.product_id::text", label: "p.name", join: "join products p on p.id = s.product_id" },
};

export async function querySummaries(
  tenantId: string,
  q: { factoryId: string; lineId?: string; from: Date; to: Date; groupBy?: GroupBy; top?: number },
): Promise<SummaryResult> {
  const where = `s.factory_id = $1 and s.period_start >= $2 and s.period_start < $3 and ($4::uuid is null or s.line_id = $4)`;
  const params = [q.factoryId, q.from.toISOString(), q.to.toISOString(), q.lineId ?? null];
  return withClaims({ app_role: "api_key", tenant_id: tenantId }, async (c) => {
    const t = (await c.query(
      `select coalesce(sum(total_inspected),0)::bigint ins, coalesce(sum(total_defects),0)::bigint def,
              coalesce(bool_or(simulated), false) sim from inspection_summaries s where ${where}`, params)).rows[0];
    const inspected = Number(t.ins), defects = Number(t.def);
    const types = (await c.query(
      `select d.defect_code code, dt.name_ko, dt.category, sum(d.count)::bigint n
         from inspection_summaries s join inspection_summary_defects d on d.summary_id = s.id
         join defect_types dt on dt.code = d.defect_code
        where ${where} group by 1,2,3 order by n desc, code`, params)).rows;
    const by_type: TypeRow[] = types.map((r) => ({ code: r.code, name_ko: r.name_ko, category: r.category,
      count: Number(r.n), rate: rate(Number(r.n), inspected) }));
    const by_category = Object.fromEntries(CATS.map((cat) => {
      const n = by_type.filter((x) => x.category === cat).reduce((a, x) => a + x.count, 0);
      return [cat, { count: n, rate: rate(n, inspected) }];
    })) as SummaryResult["totals"]["by_category"];

    let groups: GroupRow[] | undefined;
    if (q.groupBy) {
      const g = GROUP_SQL[q.groupBy];
      const rows = (await c.query(
        `with base as (
           select ${g.key} k, ${g.label || g.key} lbl, s.id, s.total_inspected, s.total_defects
             from inspection_summaries s ${g.join} where ${where})
         select b.k, b.lbl, sum(b.total_inspected)::bigint ins, sum(b.total_defects)::bigint def,
           coalesce((select jsonb_object_agg(cat, n) from (
              select dt.category cat, sum(d.count) n from inspection_summary_defects d
                join defect_types dt on dt.code = d.defect_code
               where d.summary_id in (select id from base b2 where b2.k = b.k) group by dt.category) x), '{}') cats
           from base b group by b.k, b.lbl order by b.lbl, b.k`, params)).rows;
      groups = rows.map((r) => ({
        key: r.k, label: r.lbl, inspected: Number(r.ins), defects: Number(r.def),
        defect_rate: rate(Number(r.def), Number(r.ins)),
        by_category: Object.fromEntries(CATS.map((cat) => [cat, Number(r.cats[cat] ?? 0)])) as Record<Category, number>,
      }));
    }
    return {
      simulated: t.sim, from: q.from.toISOString(), to: q.to.toISOString(), timezone: "Asia/Seoul",
      totals: { inspected, defects, defect_rate: rate(defects, inspected), by_category },
      by_type, top: by_type.slice(0, q.top ?? 5), ...(groups ? { groups } : {}),
    };
  });
}
