import { notFound } from "next/navigation";
import { asOperator } from "@/lib/session";
import { listPartnerVendors, listConnections, STAGES, STAGE_LABEL, CONN_STATUS_LABEL } from "@/lib/partners";
import { Badge, Card, PageHeader, inputCls, btnCls, fmtDate } from "@/components/ui";
import { createApiAction, moveStageAction, createConnectionAction, rotateAction, pullNowAction } from "../actions";

const CONN_TONE = { ok: "green", error: "red", disconnected: "stone", paused: "amber" } as const;

export default async function PartnerDetail({ params }: { params: Promise<{ vendorId: string }> }) {
  const { vendorId } = await params;
  const data = await asOperator(async (c) => {
    const v = (await listPartnerVendors(c)).find((x) => x.id === vendorId);
    if (!v) return null;
    const conns = await listConnections(c, vendorId);
    const factories = (await c.query(`select f.id, t.name || ' / ' || f.name label from factories f join tenants t on t.id=f.tenant_id order by 2`)).rows;
    return { v, conns, factories };
  });
  if (!data) notFound();
  const { v, conns, factories } = data;
  return (
    <>
      <PageHeader title={v.name} sub="API 카탈로그 · 고객 공장별 연결 · 자격증명" />
      <Card title="API 카탈로그 (개발 단계)" className="mb-4">
        <div className="grid grid-cols-3 gap-3">
          {STAGES.map((s, i) => (
            <div key={s} className="bg-stone-50 rounded p-2 min-h-32">
              <p className="text-xs font-semibold text-stone-500 mb-2">{STAGE_LABEL[s]}</p>
              {v.apis.filter((a) => a.stage === s).map((a) => (
                <div key={a.id} className="bg-white border rounded p-2 mb-2 text-sm">
                  <p className="font-medium">{a.name}</p>
                  <p className="text-xs text-stone-500">{a.description}</p>
                  <div className="flex justify-between mt-1 text-xs">
                    {i > 0 ? <form action={moveStageAction.bind(null, vendorId, a.id, STAGES[i - 1])}><button className="underline">← {STAGE_LABEL[STAGES[i - 1]]}</button></form> : <span />}
                    {i < 2 && <form action={moveStageAction.bind(null, vendorId, a.id, STAGES[i + 1])}><button className="underline">{STAGE_LABEL[STAGES[i + 1]]} →</button></form>}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <form action={createApiAction.bind(null, vendorId)} className="grid grid-cols-4 gap-2 mt-3">
          <input name="name" required placeholder="API 이름" className={inputCls} />
          <input name="description" placeholder="설명" className={inputCls} />
          <input name="doc_url" placeholder="문서 URL" className={inputCls} />
          <button className={`${btnCls} mt-1`}>+ Backlog에 추가</button>
        </form>
      </Card>

      <Card title="고객 공장별 연결">
        <div className="space-y-3">
          {conns.map((cn) => {
            const max = Math.max(1, ...cn.calls_7d.map((d) => d.calls));
            return (
              <div key={cn.id} className="border rounded p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <b>{cn.tenant_name} / {cn.factory_name}</b> · {cn.api_name}
                  <Badge>{cn.environment}</Badge>
                  <Badge tone={CONN_TONE[cn.status as keyof typeof CONN_TONE]}>{CONN_STATUS_LABEL[cn.status]}</Badge>
                  {cn.simulated && <Badge tone="amber">시뮬레이션</Badge>}
                  <form action={pullNowAction.bind(null, vendorId, cn.id)} className="ml-auto"><button className="border rounded px-2 py-0.5 text-xs">지금 호출</button></form>
                </div>
                <div className="grid grid-cols-4 gap-3 text-xs">
                  <div><p className="text-stone-500">API Key</p><p className="font-mono">{cn.key_masked ?? "미등록"}</p></div>
                  <div><p className="text-stone-500">Secret</p><p className="font-mono">{cn.secret_masked ?? "미등록"}</p></div>
                  <div><p className="text-stone-500">만료일 / 교체일</p><p>{cn.expires_at ?? "-"} / {fmtDate(cn.rotated_at)}</p></div>
                  <div><p className="text-stone-500">마지막 수신</p><p>{fmtDate(cn.last_received_at)}</p></div>
                </div>
                {cn.last_error && <p className="text-xs text-red-700 mt-1">마지막 오류: {cn.last_error}</p>}
                <div className="mt-2">
                  <p className="text-xs text-stone-500">최근 7일 호출 (빨강 = 실패)</p>
                  <div className="flex items-end gap-1 h-12">
                    {cn.calls_7d.map((d) => (
                      <div key={d.day} className="flex flex-col items-center w-8" title={`${d.day}: ${d.calls}회, 실패 ${d.failures}`}>
                        <div className="w-4 bg-red-400" style={{ height: `${(d.failures / max) * 36}px` }} />
                        <div className="w-4 bg-stone-700" style={{ height: `${((d.calls - d.failures) / max) * 36}px` }} />
                        <span className="text-[9px] text-stone-500">{d.day}</span>
                      </div>
                    ))}
                    {cn.calls_7d.length === 0 && <span className="text-xs text-stone-400">호출 기록 없음</span>}
                  </div>
                </div>
                <details className="mt-2">
                  <summary className="text-xs cursor-pointer text-stone-600">자격증명 교체</summary>
                  <form action={rotateAction.bind(null, vendorId, cn.id)} className="grid grid-cols-4 gap-2 mt-2">
                    <input name="api_key" required placeholder="새 API Key" autoComplete="off" className={inputCls} />
                    <input name="secret" required type="password" placeholder="새 Secret" autoComplete="new-password" className={inputCls} />
                    <input name="expires_at" type="date" className={inputCls} />
                    <button className={`${btnCls} mt-1`}>교체</button>
                  </form>
                  <p className="text-[11px] text-stone-500 mt-1">저장 후에는 끝 4자리만 볼 수 있습니다. 원문은 다시 조회할 수 없습니다.</p>
                </details>
              </div>
            );
          })}
        </div>
        <form action={createConnectionAction.bind(null, vendorId)} className="grid grid-cols-4 gap-2 mt-4">
          <select name="vendor_api_id" className={inputCls}>{v.apis.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <select name="factory_id" className={inputCls}>{factories.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          <select name="environment" className={inputCls}><option value="prod">prod</option><option value="sandbox">sandbox</option></select>
          <button className={`${btnCls} mt-1`}>+ 연결 추가</button>
        </form>
      </Card>
    </>
  );
}
