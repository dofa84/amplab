import { test, expect, beforeEach } from "vitest";
import { pool } from "@/lib/db";
import { seedDemo } from "@/lib/seed";
import { resetData } from "./helpers";

beforeEach(resetData);

test("seed is idempotent", async () => {
  const first = await seedDemo();
  expect(first.apiKeyPlaintext).toMatch(/^amp_live_/);
  const second = await seedDemo();
  expect(second.apiKeyPlaintext).toBeNull();
  const v = await pool.query("select count(*)::int n from vendors");
  const l = await pool.query("select count(*)::int n from lines");
  expect(v.rows[0].n).toBe(3);
  expect(l.rows[0].n).toBe(3);
});

test("only the simulated Demo Vision vendor is a partner", async () => {
  await seedDemo();
  const r = await pool.query("select name from vendors where status='partner'");
  expect(r.rows.map((x) => x.name)).toEqual(["Demo Vision"]);
  const c = await pool.query("select simulated from connections");
  expect(c.rows).toEqual([{ simulated: true }]);
  const cred = await pool.query("select api_key_enc from connection_credentials");
  expect(cred.rows[0].api_key_enc).not.toMatch(/^mock_/);
});
