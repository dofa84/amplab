import { pool } from "@/lib/db";

/** Run a query as a given JWT-claims identity, mimicking Supabase's request context. */
export async function asClaims(claims: Record<string, unknown> | null, sql: string, params: unknown[] = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claims', $1, true)", [claims ? JSON.stringify(claims) : ""]);
    const r = await c.query(sql, params);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

export async function resetData() {
  await pool.query(`do $$ declare r record; begin
    for r in select tablename from pg_tables where schemaname='public' and tablename <> 'defect_types' loop
      execute format('truncate table public.%I cascade', r.tablename);
    end loop; end $$;`);
}

export async function makeTenant(name: string, kind: "operator" | "customer" = "customer") {
  const r = await pool.query("insert into tenants(name, kind) values ($1,$2) returning id", [name, kind]);
  return r.rows[0].id as string;
}
