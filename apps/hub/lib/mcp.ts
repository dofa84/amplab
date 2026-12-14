import { verifyApiKey, type Scope } from "./apiKeys";
import { withClaims } from "./db";
import { isUuid } from "./apiAuth";
import { querySummaries, thisWeekKst, type GroupBy } from "./inspection";

/** Minimal MCP server (Streamable HTTP, JSON responses, stateless) over the same data as /api/v1. */
type Tool = {
  name: string; description: string; scope: Scope; inputSchema: Record<string, unknown>;
  run: (tenantId: string, a: Record<string, unknown>) => Promise<unknown>;
};

const asKey = (tenantId: string, sql: string, params: unknown[] = []) =>
  withClaims({ app_role: "api_key", tenant_id: tenantId }, async (c) => (await c.query(sql, params)).rows);

class ToolInputError extends Error {}

export const TOOLS: Tool[] = [
  {
    name: "list_factories", scope: "read:master", description: "이 키로 볼 수 있는 공장 목록",
    inputSchema: { type: "object", properties: {} },
    run: (t) => asKey(t, "select id, name from factories order by name"),
  },
  {
    name: "list_lines", scope: "read:master", description: "공장의 생산 라인 목록",
    inputSchema: { type: "object", properties: { factory_id: { type: "string", format: "uuid" } }, required: ["factory_id"] },
    run: (t, a) => {
      if (!isUuid(a.factory_id as string)) throw new ToolInputError("factory_id must be a uuid");
      return asKey(t, "select id, name from lines where factory_id = $1 order by name", [a.factory_id]);
    },
  },
  {
    name: "list_defect_types", scope: "read:master", description: "표준 불량 코드 목록 (포장·이물·공정)",
    inputSchema: { type: "object", properties: {} },
    run: (t) => asKey(t, "select code, category, name_ko from defect_types order by category, code"),
  },
  {
    name: "get_inspection_summary", scope: "read:inspection",
    description: "기간·라인별 검사 수량, 포장 불량률, 이물 비율, 불량 Top N. 기간 기본값은 이번 주(KST, 월요일 시작).",
    inputSchema: {
      type: "object", required: ["factory_id"],
      properties: {
        factory_id: { type: "string", format: "uuid" }, line_id: { type: "string", format: "uuid" },
        from: { type: "string", format: "date-time" }, to: { type: "string", format: "date-time" },
        group_by: { type: "string", enum: ["hour", "day", "line", "product"] }, top: { type: "integer", minimum: 1, maximum: 50 },
      },
    },
    run: (t, a) => {
      const week = thisWeekKst();
      const from = a.from ? new Date(String(a.from)) : week.from;
      const to = a.to ? new Date(String(a.to)) : week.to;
      const top = a.top === undefined ? 5 : Number(a.top);
      const g = a.group_by as string | undefined;
      if (!isUuid(a.factory_id as string) || (a.line_id && !isUuid(a.line_id as string)) || isNaN(+from) || isNaN(+to) || to <= from
          || (g && !["hour", "day", "line", "product"].includes(g)) || !Number.isInteger(top) || top < 1 || top > 50) {
        throw new ToolInputError("invalid arguments");
      }
      return querySummaries(t, { factoryId: a.factory_id as string, lineId: (a.line_id as string) || undefined, from, to, groupBy: g as GroupBy | undefined, top });
    },
  },
];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
const ok = (id: Rpc["id"], result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
const err = (id: Rpc["id"], code: number, message: string) => Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handleMcp(req: Request): Promise<Response> {
  let m: Rpc;
  try { m = await req.json(); } catch { return err(null, -32700, "parse error"); }
  const h = req.headers.get("authorization") ?? "";
  const key = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  const toolName = m.method === "tools/call" ? String(m.params?.name ?? "") : "";
  const v = key ? await verifyApiKey(key, `MCP ${m.method ?? "?"}${toolName ? " " + toolName : ""}`) : null;
  if (!v) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (m.id === undefined) return new Response(null, { status: 202 }); // notification

  switch (m.method) {
    case "initialize":
      return ok(m.id, {
        protocolVersion: (m.params?.protocolVersion as string) ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "amplab-hub", version: "0.1.0" },
        instructions: "식품 공장 비전검사 요약 데이터(포장 불량, 이물)를 조회합니다. 먼저 list_factories로 공장 id를 얻으세요.",
      });
    case "ping":
      return ok(m.id, {});
    case "tools/list":
      return ok(m.id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === toolName);
      if (!tool) return err(m.id, -32602, `unknown tool: ${toolName}`);
      const fail = (text: string) => ok(m.id, { content: [{ type: "text", text }], isError: true });
      if (!v.scopes.includes(tool.scope)) return fail(`forbidden: requires scope ${tool.scope}`);
      try {
        const data = await tool.run(v.tenantId, (m.params?.arguments as Record<string, unknown>) ?? {});
        return ok(m.id, { content: [{ type: "text", text: JSON.stringify(data) }] });
      } catch (e) {
        if (e instanceof ToolInputError) return fail(e.message);
        throw e;
      }
    }
    default:
      return err(m.id, -32601, `method not found: ${m.method}`);
  }
}
