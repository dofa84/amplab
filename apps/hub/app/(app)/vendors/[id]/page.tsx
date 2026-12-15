import Link from "next/link";
import { notFound } from "next/navigation";
import { customersForVendor, STAGE_LABEL } from "@/lib/customers";
import { StageBadge } from "@/components/StageBadge";
import { asOperator } from "@/lib/session";
import { getVendor, STATUSES, STATUS_LABEL } from "@/lib/vendors";
import { Badge, Card, PageHeader, STATUS_TONE, inputCls, areaCls, btnCls, fmtDate } from "@/components/ui";
import { VendorForm } from "@/components/VendorForm";
import { updateVendorAction, changeStatusAction, addContactAction, addContactLogAction } from "../actions";

export default async function VendorDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await asOperator(async (c) => {
    const v = await getVendor(c, id);
    return v ? { v, shared: await customersForVendor(c, id) } : null;
  });
  if (!data) notFound();
  const { v, shared } = data;
  const unverified = v.source === "auto_search" && !v.verified;
  return (
    <>
      <PageHeader no="02" title={v.name} sub={v.website ?? undefined}
        action={<div className="flex items-center gap-3"><Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge>
          <Link href={`/vendors/${id}/proposal`} className={btnCls}>제안 메일 작성 →</Link></div>} />
      {unverified && (
        <p className="mb-6 text-sm border-l-4 border-caution bg-surface px-4 py-3">
          자동 검색으로 등록된 미검증 업체입니다. 연락처·고객사 정보는 출처({v.source_url ?? "없음"})를 확인한 뒤 사용하세요.
        </p>
      )}
      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-6">
          <Card title="기본 정보"><VendorForm action={updateVendorAction.bind(null, id)} v={v} submit="저장" /></Card>
          <Card title="컨택 기록">
            <form action={addContactLogAction.bind(null, id)} className="grid grid-cols-4 gap-2 mb-4">
              <select name="method" className={inputCls}><option value="email">이메일</option><option value="call">전화</option><option value="meeting">미팅</option><option value="other">기타</option></select>
              <input name="next_action" placeholder="다음 액션" className={`${inputCls} col-span-2`} />
              <input name="next_action_due" type="date" className={inputCls} />
              <textarea name="body" required placeholder="컨택 내용" rows={2} className={`${areaCls} col-span-3`} />
              <button className={`${btnCls} self-end`}>기록 추가</button>
            </form>
            <ol className="space-y-3">
              {v.logs.map((l) => (
                <li key={l.id} className="border-l-4 border-pg pl-3 text-sm">
                  <p className="text-xs text-mute">{fmtDate(l.at)} · {l.method} · {l.author_email}</p>
                  <p className="whitespace-pre-wrap">{l.body}</p>
                  {l.next_action && <p className="text-xs font-semibold text-ink mt-1">다음: {l.next_action} {l.next_action_due ? `(${String(l.next_action_due).slice(0, 10)})` : ""}</p>}
                </li>
              ))}
              {v.logs.length === 0 && <li className="text-sm text-mute">아직 기록이 없습니다.</li>}
            </ol>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="공동 고객사" aside={<span className="text-xs text-sub">{shared.length}곳</span>}>
            <p className="text-xs text-sub mb-3">고객사 관리에서 이 벤더를 쓴다고 기록된 고객사입니다.</p>
            <ul>
              {shared.map((x) => (
                <li key={x.id} className="border-b border-line py-2.5 last:border-0">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/customers/${x.id}`} className="font-bold hover:underline underline-offset-2">{x.name}</Link>
                    <StageBadge stage={x.stage} />
                  </div>
                  {x.main_items && <p className="text-xs text-sub mt-0.5">{x.main_items}</p>}
                  {x.kind === "partial" && <p className="text-[11px] text-caution font-semibold mt-0.5">&lsquo;{x.as}&rsquo;(으)로 기록됨 · 이름 부분 일치, 확인 필요</p>}
                </li>
              ))}
              {shared.length === 0 && <li className="text-sm text-mute py-2">이 벤더를 쓰는 고객사가 아직 없습니다.</li>}
            </ul>
            {shared.length > 0 && <p className="text-[11px] text-mute mt-3">{shared.filter((x) => x.stage === "won").length}곳 계약 · {shared.filter((x) => x.stage === "sql").length}곳 {STAGE_LABEL.sql} — 연동 우선순위 근거로 쓰세요.</p>}
          </Card>
          <Card title="상태 변경">
            <form action={changeStatusAction.bind(null, id)} className="flex gap-2">
              <select name="status" defaultValue={v.status} className={inputCls}>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <button className={`${btnCls} mt-1 whitespace-nowrap shrink-0`}>변경</button>
            </form>
            <ul className="mt-4 text-xs text-sub space-y-1 border-t border-line pt-3">
              {v.history.map((h) => <li key={h.id}>{fmtDate(h.at)} {STATUS_LABEL[h.from_status as keyof typeof STATUS_LABEL] ?? "-"} → {STATUS_LABEL[h.to_status as keyof typeof STATUS_LABEL]} ({h.changed_by})</li>)}
            </ul>
          </Card>
          <Card title="연락처">
            <ul className="space-y-2 mb-3 text-sm">
              {v.contacts.map((p) => (
                <li key={p.id}>
                  <p className="font-medium">{p.name ?? "-"} <span className="text-sub font-normal">{p.title}</span> {unverified && <Badge tone="amber">미검증</Badge>}</p>
                  <p className="text-xs text-sub">{[p.email, p.phone].filter(Boolean).join(" · ")}</p>
                </li>
              ))}
              {v.contacts.length === 0 && <li className="text-mute">등록된 연락처가 없습니다.</li>}
            </ul>
            <form action={addContactAction.bind(null, id)} className="space-y-1">
              <input name="name" placeholder="이름" className={inputCls} />
              <input name="title" placeholder="직함" className={inputCls} />
              <input name="email" placeholder="이메일" className={inputCls} />
              <input name="phone" placeholder="전화" className={inputCls} />
              <button className={`${btnCls} mt-1`}>연락처 추가</button>
            </form>
          </Card>
          {v.discoveries.length > 0 && (
            <Card title="자동 검색 발견 기록">
              <ul className="text-xs space-y-1">{v.discoveries.map((d) => <li key={d.id}>{fmtDate(d.found_at)} · {d.keyword} · <a className="underline" href={d.source_url} target="_blank" rel="noreferrer">출처</a></li>)}</ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
