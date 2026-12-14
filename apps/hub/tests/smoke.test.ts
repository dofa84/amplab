import { test, expect } from "vitest";
import { pool } from "@/lib/db";
test("database is reachable", async () => {
  const r = await pool.query("select 1 as one");
  expect(r.rows[0].one).toBe(1);
});
