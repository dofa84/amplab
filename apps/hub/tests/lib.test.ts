import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import { encryptSecret, decryptSecret, mask } from "@/lib/crypto";
import { issueApiKey, verifyApiKey } from "@/lib/apiKeys";
import { resetData, makeTenant } from "./helpers";

beforeEach(resetData);

test("encrypt/decrypt round trip", () => {
  const enc = encryptSecret("sk_live_abc");
  expect(enc).not.toContain("sk_live_abc");
  expect(decryptSecret(enc)).toBe("sk_live_abc");
});

test("decrypt with a different key throws", () => {
  const enc = encryptSecret("x");
  const orig = process.env.CREDENTIALS_ENC_KEY;
  process.env.CREDENTIALS_ENC_KEY = "f".repeat(64);
  try { expect(() => decryptSecret(enc)).toThrow(); } finally { process.env.CREDENTIALS_ENC_KEY = orig; }
});

test("mask shows only last 4", () => {
  expect(mask("abcd1234")).toBe("••••1234");
});

test("withClaims applies RLS identity", async () => {
  const a = await makeTenant("A");
  await pool.query("insert into factories(tenant_id,name) values ($1,'F')", [a]);
  const n = await withClaims({ app_role: "api_key", tenant_id: crypto.randomUUID() }, (c) => c.query("select * from factories"));
  expect(n.rowCount).toBe(0);
  const m = await withClaims({ app_role: "operator" }, (c) => c.query("select * from factories"));
  expect(m.rowCount).toBe(1);
});

test("issued api key verifies, stores only a hash, and counts usage", async () => {
  const t = await makeTenant("A");
  const { id, plaintext } = await issueApiKey(t, "pantl", ["read:inspection"]);
  expect(plaintext).toMatch(/^amp_live_[0-9a-f]{32}$/);
  const row = (await pool.query("select key_hash from api_keys where id=$1", [id])).rows[0];
  expect(row.key_hash).not.toBe(plaintext);
  const v = await verifyApiKey(plaintext);
  expect(v).toEqual({ id, tenantId: t, scopes: ["read:inspection"] });
  const c = (await pool.query("select call_count from api_keys where id=$1", [id])).rows[0];
  expect(Number(c.call_count)).toBe(1);
});

test("revoked api key does not verify", async () => {
  const t = await makeTenant("A");
  const { id, plaintext } = await issueApiKey(t, "pantl", ["read:inspection"]);
  await pool.query("update api_keys set revoked_at=now() where id=$1", [id]);
  expect(await verifyApiKey(plaintext)).toBeNull();
  expect(await verifyApiKey("amp_live_nope")).toBeNull();
});
