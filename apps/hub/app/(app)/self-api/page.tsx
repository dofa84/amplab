import { headers } from "next/headers";
import { asOperator } from "@/lib/session";
import { listApiKeys, recentApiCalls } from "@/lib/selfApi";
import { TOOLS } from "@/lib/mcp";
import { Badge, Card, PageHeader, Stat, fmtDate, ghostBtnCls, tableCls, thCls, tdCls, trCls } from "@/components/ui";
import { IssueKeyForm } from "@/components/IssueKeyForm";
import { revokeKeyAction } from "./actions";

const REST = [
  { method: "GET", path: "/api/v1/factories", scope: "read:master", desc: "공장 목록" },
  { method: "GET", path: "/api/v1/factories/{id}/lines", scope: "read:master", desc: "공장의 생산 라인 목록" },
  { method: "GET", path: "/api/v1/defect-types", scope: "read:master", desc: "표준 불량 코드 14종 (포장·이물·공정)" },
  { method: "GET", path: "/api/v1/inspection-summaries", scope: "read:inspection",
    desc: "검사 수량·포장 불량률·이물 비율·불량 Top N", params: "factory_id, line_id?, from?, to?, group_by=hour|day|line|product, top?" },
];

const SAMPLE = `{
  "totals": { "total_inspected": 166322, "defect_count": 1876,
    "by_category": { "packaging": 1763, "foreign": 113 } },
  "top": [ { "code": "packaging.seal", "name_ko": "실링 불량", "count": 702 }, … ],
  "groups": [ { "key": "…", "label": "3번 라인 박스 포장", "total_inspected": 55102, … } ]
}`;

/** "GET /api/v1/x?factory_id=<uuid>&from=…" → readable: UUIDs shortened, query decoded. */
function shortEndpoint(e: string) {
  let out = e;
  try { out = decodeURIComponent(e); } catch {}
  return out.replace(/([0-9a-f]{8})-[0-9a-f-]{27}/gi, "$1…").replace(/(\d{4}-\d{2}-\d{2})T[\d:.]+Z/g, "$1");
}

export default async function SelfApiPage() {
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const { keys, calls, tenants } = await asOperator(async (c) => ({
    keys: await listApiKeys(c),
    calls: await recentApiCalls(c, 12),
    tenants: (await c.query("select id, name from tenants where kind = 'customer' order by name")).rows as { id: string; name: string }[],
  }));
  const active = keys.filter((k) => !k.revoked_at);
  const total = keys.reduce((s, k) => s + k.call_count, 0);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }).slice(5);
  const todayCalls = keys.reduce((s, k) => s + (k.calls_7d.find((d) => d.day === today)?.calls ?? 0), 0);

  return (
    <>
      <PageHeader no="03" mark="자체" title="API 관리" sub="판틀 AI·외부 시스템이 허브의 표준화된 검사 데이터를 읽어 가는 REST API와 MCP 서버" />

      <div className="grid grid-cols-4 gap-4 mb-6">
        <Stat label="활성 API 키" value={active.length} note={`폐기 ${keys.length - active.length}개`} />
        <Stat label="누적 호출" value={total.toLocaleString()} note="키 발급 이후 전체" />
        <Stat label="오늘 호출 (KST)" value={todayCalls.toLocaleString()} accent />
        <Stat label="제공 인터페이스" value={`${REST.length} + ${TOOLS.length}`} note="REST 엔드포인트 + MCP 도구" />
      </div>

      <Card title="API 키" className="mb-6">
        <div className="overflow-x-auto mb-6">
          <table className={tableCls}>
            <thead><tr>{["이름", "고객사", "키", "권한 범위", "최근 7일", "누적", "마지막 사용", "상태", ""].map((x) => <th key={x} className={thCls}>{x}</th>)}</tr></thead>
            <tbody>
              {keys.map((k) => {
                const max = Math.max(1, ...k.calls_7d.map((d) => d.calls));
                return (
                  <tr key={k.id} className={`${trCls} ${k.revoked_at ? "opacity-50" : ""}`}>
                    <td className={`${tdCls} font-bold`}>{k.name}</td>
                    <td className={`${tdCls} text-sub`}>{k.tenant_name}</td>
                    <td className={`${tdCls} font-mono text-xs`}>{k.prefix}…</td>
                    <td className={tdCls}><div className="flex flex-wrap gap-1">{k.scopes.map((s) => <Badge key={s} tone={s === "read:inspection" ? "green" : "stone"}>{s}</Badge>)}</div></td>
                    <td className={tdCls}>
                      <div className="flex items-end gap-0.5 h-6" title={k.calls_7d.map((d) => `${d.day}: ${d.calls}회`).join("\n")}>
                        {k.calls_7d.map((d) => <i key={d.day} className="block w-2 bg-ink" style={{ height: `${Math.max(2, (d.calls / max) * 24)}px` }} />)}
                        {k.calls_7d.length === 0 && <span className="text-xs text-mute">-</span>}
                      </div>
                    </td>
                    <td className={`${tdCls} tabular-nums`}>{k.call_count.toLocaleString()}</td>
                    <td className={`${tdCls} text-xs text-sub whitespace-nowrap`}>{fmtDate(k.last_used_at)}</td>
                    <td className={tdCls}>{k.revoked_at ? <Badge tone="red">폐기됨</Badge> : <Badge tone="green">활성</Badge>}</td>
                    <td className={tdCls}>{!k.revoked_at && <form action={revokeKeyAction.bind(null, k.id)}><button className={ghostBtnCls}>폐기</button></form>}</td>
                  </tr>
                );
              })}
              {keys.length === 0 && <tr><td colSpan={9} className="px-3 py-10 text-center text-mute">발급된 키가 없습니다.</td></tr>}
            </tbody>
          </table>
        </div>
        <IssueKeyForm tenants={tenants} />
      </Card>

      <div className="grid grid-cols-5 gap-6 mb-6">
        <Card title="최근 호출" className="col-span-2" aside={<span className="flex items-center gap-1.5 text-xs text-sub"><i className="inline-block size-2 bg-pg animate-pulse" />실시간 기록</span>}>
          <ol className="text-sm">
            {calls.map((x) => (
              <li key={x.id} className="border-b border-line py-2 last:border-0">
                <p className="font-mono text-xs break-all">{shortEndpoint(x.endpoint)}</p>
                <p className="text-[11px] text-mute mt-0.5">{fmtDate(x.created_at)} · {x.key_name}</p>
              </li>
            ))}
            {calls.length === 0 && <li className="text-mute py-6 text-center">아직 호출이 없습니다. MES AI 어시스턴트에서 질문해 보세요.</li>}
          </ol>
        </Card>

        <Card title="REST API" className="col-span-3">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs mb-3">
            <dt className="text-sub">기준 URL</dt><dd><code className="font-mono bg-field border border-line px-1.5 py-0.5 rounded-sm">{base}</code></dd>
            <dt className="text-sub">인증</dt><dd><code className="font-mono bg-field border border-line px-1.5 py-0.5 rounded-sm">Authorization: Bearer amp_live_…</code></dd>
          </dl>
          <ul>
            {REST.map((e) => (
              <li key={e.path} className="border-t border-line py-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold bg-ink text-paper px-1.5 py-0.5 rounded-sm">{e.method}</span>
                  <code className="font-mono text-sm font-semibold">{e.path}</code>
                  <span className="ml-auto"><Badge tone={e.scope === "read:inspection" ? "green" : "stone"}>{e.scope}</Badge></span>
                </div>
                <p className="text-sm text-sub mt-1">{e.desc}</p>
                {e.params && <p className="text-xs text-mute mt-0.5 font-mono">{e.params}</p>}
              </li>
            ))}
          </ul>
          <details className="mt-2 border-t border-line pt-3">
            <summary className="text-sm cursor-pointer font-semibold">응답 예시 · inspection-summaries</summary>
            <pre className="mt-2 bg-ink text-paper text-xs p-4 rounded-sm overflow-x-auto">{SAMPLE}</pre>
          </details>
        </Card>
      </div>

      <Card title="MCP 서버" aside={<Badge tone="green">Streamable HTTP · JSON-RPC 2.0</Badge>}>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="text-sm text-sub mb-3">AI 에이전트(판틀 AI, Claude 등)가 도구로 바로 연결합니다. 같은 API 키와 권한 범위를 씁니다.</p>
            <ul>
              {TOOLS.map((t) => (
                <li key={t.name} className="border-t border-line py-2.5">
                  <div className="flex items-center gap-2">
                    <i className="inline-block size-2 bg-pg" /><code className="font-mono text-sm font-semibold">{t.name}</code>
                    <span className="ml-auto"><Badge tone={t.scope === "read:inspection" ? "green" : "stone"}>{t.scope}</Badge></span>
                  </div>
                  <p className="text-xs text-sub mt-0.5 pl-4">{t.description}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold mb-2">클라이언트 설정 예시</p>
            <pre className="bg-ink text-paper text-xs p-4 rounded-sm overflow-x-auto">{`{
  "mcpServers": {
    "amplab-hub": {
      "type": "http",
      "url": "${base}/api/mcp",
      "headers": { "Authorization": "Bearer amp_live_…" }
    }
  }
}`}</pre>
            <p className="text-sm font-semibold mt-4 mb-2">호출 예시</p>
            <pre className="bg-ink text-paper text-xs p-4 rounded-sm overflow-x-auto">{`curl -X POST ${base}/api/mcp \\
  -H "Authorization: Bearer amp_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`}</pre>
          </div>
        </div>
      </Card>
    </>
  );
}
