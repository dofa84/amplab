import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import { createCustomer } from "@/lib/customers";
import { addCredential, listCredentials, rotateCredential, revokeCredential, AUTH_TYPES } from "@/lib/customerCredentials";
import { resetData, makeTenant } from "./helpers";

beforeEach(async () => { await resetData(); await makeTenant("판틀(운영)", "operator"); });
const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "a@b.c" }, fn);

const base = { vendor_name: "SAIGE", environment: "prod", auth_type: "key_secret", base_url: "https://api.saige.test/v1",
  key: "sk_live_ABCDEFGH1234", secret: "shh_secret_9876", consent_at: "2026-12-10", consent_by: "박안전 과장" };

test("auth types and their required fields", () => {
  expect(Object.keys(AUTH_TYPES)).toEqual(["api_key", "key_secret", "oauth2", "basic"]);
});

test("stores key and secret encrypted; list shows only masked values, never ciphertext or plaintext", async () => {
  const cu = await op((c) => createCustomer(c, "a", { name: "가나푸드" }));
  await op((c) => addCredential(c, "a@b.c", cu, base));
  const raw = (await pool.query("select * from customer_credentials")).rows[0];
  expect(JSON.stringify(raw)).not.toContain("ABCDEFGH1234");
  expect(JSON.stringify(raw)).not.toContain("secret_9876");
  const [k] = await op((c) => listCredentials(c, cu));
  expect(k).toMatchObject({ vendor_name: "SAIGE", key_masked: "••••1234", secret_masked: "••••9876", status: "active", consent_by: "박안전 과장" });
  expect(JSON.stringify(k)).not.toMatch(/_enc|ABCDEFGH|secret_9876/);
  expect((await pool.query("select action from audit_logs where action like 'customer.credential%'")).rows.map((r) => r.action)).toEqual(["customer.credential_add"]);
});

test("validation: consent is required, URLs must be https, fields depend on auth type", async () => {
  const cu = await op((c) => createCustomer(c, "a", { name: "가나푸드" }));
  const add = (x: Partial<typeof base> & Record<string, string>) => op((c) => addCredential(c, "a", cu, { ...base, ...x }));
  await expect(add({ consent_at: "" })).rejects.toThrow("동의");
  await expect(add({ base_url: "http://api.x.test" })).rejects.toThrow("https");
  await expect(add({ secret: "" })).rejects.toThrow("Secret");
  await expect(add({ auth_type: "oauth2", token_url: "" })).rejects.toThrow("Token URL");
  await expect(add({ vendor_name: " " })).rejects.toThrow();
  await expect(add({ auth_type: "nope" })).rejects.toThrow();
  await add({ auth_type: "api_key", secret: "" }); // key only is fine
  await add({ auth_type: "oauth2", token_url: "https://auth.saige.test/token", scopes: "read:inspection" });
  expect(await op((c) => listCredentials(c, cu))).toHaveLength(2);
});

test("expiry status: expired, expiring within 30 days, ok", async () => {
  const cu = await op((c) => createCustomer(c, "a", { name: "가나푸드" }));
  const now = new Date("2026-12-15T00:00:00Z");
  await op((c) => addCredential(c, "a", cu, { ...base, vendor_name: "A", expires_at: "2026-12-01" }));
  await op((c) => addCredential(c, "a", cu, { ...base, vendor_name: "B", expires_at: "2027-01-05" }));
  await op((c) => addCredential(c, "a", cu, { ...base, vendor_name: "C", expires_at: "2027-06-01" }));
  const r = await op((c) => listCredentials(c, cu, now));
  expect(Object.fromEntries(r.map((x) => [x.vendor_name, x.expiry]))).toEqual({ A: "expired", B: "expiring", C: "ok" });
});

test("rotate replaces values and records rotated_at; revoke deactivates", async () => {
  const cu = await op((c) => createCustomer(c, "a", { name: "가나푸드" }));
  await op((c) => addCredential(c, "a", cu, base));
  const [k] = await op((c) => listCredentials(c, cu));
  await op((c) => rotateCredential(c, "a", k.id, { key: "sk_new_key_5555", secret: "new_sec_7777", expires_at: "2027-12-31" }));
  const [r] = await op((c) => listCredentials(c, cu));
  expect(r).toMatchObject({ key_masked: "••••5555", secret_masked: "••••7777" });
  expect(r.rotated_at).not.toBeNull();
  await expect(op((c) => rotateCredential(c, "a", k.id, { key: "" }))).rejects.toThrow();
  await op((c) => revokeCredential(c, "a", k.id));
  expect((await op((c) => listCredentials(c, cu)))[0].status).toBe("revoked");
  await expect(op((c) => rotateCredential(c, "a", k.id, { key: "x_1234567" }))).rejects.toThrow("폐기");
});
