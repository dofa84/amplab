import { withClaims } from "./db";
import { decryptSecret } from "./crypto";
import type { VendorSummary } from "./simulator";
import { GET as mockVendorGET } from "@/app/api/mock-vendor/v1/summaries/route";

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Calls the in-app fake vendor handler directly (a Worker cannot fetch its own URL). Credentials are still checked. */
export const mockVendorFetch: Fetcher = (url, init) => mockVendorGET(new Request(url, init));

const MAX_ATTEMPTS = 4; // 1 try + 3 retries

export async function pullConnection(
  connectionId: string, from: Date, to: Date,
  opts: { fetcher?: Fetcher; retryDelayMs?: number } = {},
): Promise<{ ok: boolean; upserted: number }> {
  const ctx = await withClaims({ app_role: "service" }, async (c) => {
    const r = await c.query(
      `select cn.tenant_id, cn.factory_id, cn.simulated, va.vendor_id, cc.api_key_enc, cc.secret_enc
         from connections cn join vendor_apis va on va.id = cn.vendor_api_id
         join connection_credentials cc on cc.connection_id = cn.id where cn.id = $1`, [connectionId]);
    if (!r.rows[0]) throw new Error("connection or credentials not found");
    return r.rows[0];
  });
  const fetcher = opts.fetcher ?? (ctx.simulated ? mockVendorFetch : fetch);
  const url = `https://mock-vendor.local/api/mock-vendor/v1/summaries?connection=${connectionId}&from=${from.toISOString()}&to=${to.toISOString()}`;
  const headers = { "x-api-key": decryptSecret(ctx.api_key_enc), "x-api-secret": decryptSecret(ctx.secret_enc) };

  let data: VendorSummary[] | null = null;
  let lastError = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS && !data; attempt++) {
    const t0 = Date.now();
    let ok = false, status: number | null = null, err: string | null = null;
    try {
      const res = await fetcher(url, { headers });
      status = res.status;
      if (res.ok) { data = (await res.json()).data; ok = true; } else err = `HTTP ${res.status}`;
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
    }
    if (err) lastError = err;
    await withClaims({ app_role: "service" }, (c) => c.query(
      `insert into connection_call_logs(tenant_id,connection_id,ok,status_code,latency_ms,error) values ($1,$2,$3,$4,$5,$6)`,
      [ctx.tenant_id, connectionId, ok, status, Date.now() - t0, err]));
    if (!data && attempt < MAX_ATTEMPTS && opts.retryDelayMs !== 0) {
      await new Promise((r) => setTimeout(r, (opts.retryDelayMs ?? 1000) * attempt));
    }
  }

  if (!data) {
    await withClaims({ app_role: "service" }, (c) =>
      c.query("update connections set status='error', last_error=$2 where id=$1", [connectionId, lastError]));
    return { ok: false, upserted: 0 };
  }

  const rows = data;
  const upserted = await withClaims({ app_role: "service" }, async (c) => {
    const lines = (await c.query("select id from lines where factory_id=$1 order by name", [ctx.factory_id])).rows;
    const products = new Map((await c.query("select id, code from products where tenant_id=$1", [ctx.tenant_id])).rows
      .map((p) => [p.code, p.id]));
    const input = rows.flatMap((s) => {
      const line_id = lines[Number(s.line_ref.replace(/^L/, "")) - 1]?.id;
      const product_id = products.get(s.product_code);
      if (!line_id || !product_id) return [];
      const total = s.defects.reduce((a, d) => a + d.count, 0);
      return [{ line_id, product_id, period_start: s.period_start, period_end: s.period_end,
        inspected: s.inspected, total: Math.min(total, s.inspected), defects: s.defects }];
    });
    // One round trip for the whole batch: upsert summaries, replace their defects (raw codes mapped, unmapped → 'other').
    await c.query(
      `with input as (
         select * from jsonb_to_recordset($1::jsonb) as x(line_id uuid, product_id uuid, period_start timestamptz,
           period_end timestamptz, inspected int, total int, defects jsonb)),
       up as (
         insert into inspection_summaries(tenant_id,factory_id,line_id,product_id,period_start,period_end,
           total_inspected,total_defects,connection_id,simulated,received_at)
         select $2,$3,line_id,product_id,period_start,period_end,inspected,total,$4,$5,now() from input
         on conflict (connection_id,line_id,product_id,period_start) do update set
           period_end=excluded.period_end, total_inspected=excluded.total_inspected,
           total_defects=excluded.total_defects, simulated=excluded.simulated, received_at=now()
         returning id, line_id, product_id, period_start),
       del as (delete from inspection_summary_defects d using up where d.summary_id = up.id)
       insert into inspection_summary_defects(summary_id,tenant_id,defect_code,count,vendor_raw_code)
       select up.id, $2, coalesce(m.defect_code, 'other'), (e->>'count')::int, e->>'code'
         from up join input i on i.line_id = up.line_id and i.product_id = up.product_id and i.period_start = up.period_start
         cross join jsonb_array_elements(i.defects) e
         left join vendor_defect_mappings m on m.vendor_id = $6 and m.raw_code = e->>'code'`,
      [JSON.stringify(input), ctx.tenant_id, ctx.factory_id, connectionId, ctx.simulated, ctx.vendor_id]);
    const n = input.length;
    await c.query("update connections set status='ok', last_error=null, last_received_at=now() where id=$1", [connectionId]);
    return n;
  });
  return { ok: true, upserted };
}

/** Pull the last complete hour for every non-paused connection. */
export async function pullAllLastHour(now = new Date()) {
  const to = new Date(Math.floor(now.getTime() / 3600_000) * 3600_000);
  const from = new Date(to.getTime() - 3600_000);
  const conns = await withClaims({ app_role: "service" }, (c) =>
    c.query("select id from connections where status <> 'paused'"));
  const results = [];
  for (const { id } of conns.rows) results.push({ id, ...(await pullConnection(id, from, to)) });
  return results;
}
