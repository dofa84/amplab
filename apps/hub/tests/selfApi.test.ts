import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import { issueApiKey, verifyApiKey } from "@/lib/apiKeys";
import { listApiKeys, issueKeyAsOperator, revokeApiKey, recentApiCalls } from "@/lib/selfApi";
import { handleMcp } from "@/lib/mcp";
import { resetData, makeTenant } from "./helpers";

beforeEach(resetData);

const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "a@b.c" }, fn);

test("verifying a key with an endpoint logs the call; a revoked key logs nothing", async () => {
  const t = await makeTenant("A");
  const { id, plaintext } = await issueApiKey(t, "pantl", ["read:master"]);
  await verifyApiKey(plaintext, "GET /api/v1/factories");
  const logs = (await pool.query("select api_key_id, endpoint from api_call_logs")).rows;
  expect(logs).toEqual([{ api_key_id: id, endpoint: "GET /api/v1/factories" }]);
  await pool.query("update api_keys set revoked_at=now() where id=$1", [id]);
  await verifyApiKey(plaintext, "GET /api/v1/factories");
  expect((await pool.query("select count(*)::int n from api_call_logs")).rows[0].n).toBe(1);
});

test("listApiKeys returns tenant, usage, 7-day calls and never the hash", async () => {
  const t = await makeTenant("데모 식품공장");
  const { id, plaintext } = await issueApiKey(t, "판틀 AI", ["read:master", "read:inspection"]);
  await verifyApiKey(plaintext, "GET /api/v1/factories");
  await verifyApiKey(plaintext, "GET /api/v1/defect-types");
  const keys = await op((c) => listApiKeys(c));
  expect(keys).toHaveLength(1);
  const k = keys[0];
  expect(k).toMatchObject({ id, name: "판틀 AI", tenant_name: "데모 식품공장", call_count: 2, revoked_at: null });
  expect(k.prefix).toBe(plaintext.slice(0, 13));
  expect(k.calls_7d.reduce((s, d) => s + d.calls, 0)).toBe(2);
  expect(JSON.stringify(k)).not.toContain("key_hash");
});

test("operator issues a key (plaintext once) and revokes it with an audit row", async () => {
  const t = await makeTenant("A");
  await makeTenant("판틀(운영)", "operator");
  const { id, plaintext } = await op((c) => issueKeyAsOperator(c, { tenantId: t, name: "판틀 AI", scopes: ["read:master"], actor: "a@b.c" }));
  expect(plaintext).toMatch(/^amp_live_[0-9a-f]{32}$/);
  expect(await verifyApiKey(plaintext)).not.toBeNull();
  await op((c) => revokeApiKey(c, id, "a@b.c"));
  expect(await verifyApiKey(plaintext)).toBeNull();
  const a = (await pool.query("select action from audit_logs order by id")).rows.map((r) => r.action);
  expect(a).toEqual(["api_key.issue", "api_key.revoke"]);
});

test("issueKeyAsOperator rejects an empty scope list", async () => {
  const t = await makeTenant("A");
  await expect(op((c) => issueKeyAsOperator(c, { tenantId: t, name: "x", scopes: [], actor: "a" }))).rejects.toThrow();
});

test("recentApiCalls lists newest first with key name", async () => {
  const t = await makeTenant("A");
  const { plaintext } = await issueApiKey(t, "판틀 AI", ["read:master"]);
  await verifyApiKey(plaintext, "GET /a");
  await verifyApiKey(plaintext, "GET /b");
  const r = await op((c) => recentApiCalls(c, 10));
  expect(r.map((x) => x.endpoint)).toEqual(["GET /b", "GET /a"]);
  expect(r[0].key_name).toBe("판틀 AI");
});

const rpc = (body: unknown, key?: string) => new Request("http://x/api/mcp", {
  method: "POST", body: JSON.stringify(body),
  headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
});

test("MCP: no key → 401; initialize and tools/list work with a key", async () => {
  expect((await handleMcp(rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }))).status).toBe(401);
  const t = await makeTenant("A");
  const { plaintext } = await issueApiKey(t, "ai", ["read:master", "read:inspection"]);
  const init = await (await handleMcp(rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, plaintext))).json();
  expect(init.result.serverInfo.name).toBe("amplab-hub");
  expect(init.result.capabilities.tools).toBeDefined();
  const list = await (await handleMcp(rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, plaintext))).json();
  expect(list.result.tools.map((x: { name: string }) => x.name)).toEqual(
    ["list_factories", "list_lines", "list_defect_types", "get_inspection_summary"]);
});

test("MCP: tools/call list_factories returns tenant data; unknown tool is a JSON-RPC error", async () => {
  const t = await makeTenant("A");
  await pool.query("insert into factories(tenant_id,name) values ($1,'데모 1공장')", [t]);
  const other = await makeTenant("B");
  await pool.query("insert into factories(tenant_id,name) values ($1,'남의 공장')", [other]);
  const { plaintext } = await issueApiKey(t, "ai", ["read:master"]);
  const r = await (await handleMcp(rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_factories", arguments: {} } }, plaintext))).json();
  const data = JSON.parse(r.result.content[0].text);
  expect(data.map((f: { name: string }) => f.name)).toEqual(["데모 1공장"]);
  const bad = await (await handleMcp(rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "nope", arguments: {} } }, plaintext))).json();
  expect(bad.error.code).toBe(-32602);
  const noScope = await (await handleMcp(rpc({ jsonrpc: "2.0", id: 5, method: "tools/call",
    params: { name: "get_inspection_summary", arguments: { factory_id: crypto.randomUUID() } } }, plaintext))).json();
  expect(noScope.result.isError).toBe(true);
});

test("MCP: notification gets 202 with no body", async () => {
  const t = await makeTenant("A");
  const { plaintext } = await issueApiKey(t, "ai", ["read:master"]);
  const r = await handleMcp(rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, plaintext));
  expect(r.status).toBe(202);
});
