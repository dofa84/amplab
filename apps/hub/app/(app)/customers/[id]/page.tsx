import Link from "next/link";
import { notFound } from "next/navigation";
import { asOperator } from "@/lib/session";
import { listCredentials } from "@/lib/customerCredentials";
import { CustomerCredentials } from "@/components/CustomerCredentials";
import { getCustomer, STAGES, STAGE_LABEL, STAGE_DESC, LOG_METHODS } from "@/lib/customers";
import { STATUS_LABEL } from "@/lib/vendors";
import { Badge, Card, PageHeader, STATUS_TONE, btnCls, ghostBtnCls, inputCls, fmtDate } from "@/components/ui";
import { StageBadge } from "@/components/StageBadge";
import { EditCustomerForm, LogForm } from "@/components/CustomerForms";
import { changeStageAction, setContactAction, addVendorAction, removeVendorAction } from "../actions";

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await asOperator(async (c) => {
    const cu = await getCustomer(c, id);
    return cu ? { cu, creds: await listCredentials(c, id) } : null;
  });
  if (!data) notFound();
  const { cu, creds } = data;
  const matched = cu.vendors.filter((v) => v.match).length;

  return (
    <>
      <PageHeader no="01" mark={cu.name} title="" sub={`주요 품목 · ${cu.main_items ?? "미입력"}${cu.website ? `  ·  ${cu.website}` : ""}`} action={<div className="flex items-center gap-4"><StageBadge stage={cu.stage} /><Link href={`/customers/${id}/proposal`} className={btnCls}>제안 메일 작성 →</Link></div>} />

      {/* Stage stepper */}
      <section className="bg-surface rounded-md p-5 mb-6">
        <div className="grid grid-cols-5 gap-2">
          {STAGES.map((s, i) => {
            const on = cu.stage === s, past = STAGES.indexOf(cu.stage) > i && cu.stage !== "lost" && s !== "lost";
            return (
              <form key={s} action={changeStageAction.bind(null, id)}>
                <input type="hidden" name="stage" value={s} />
                <button disabled={on} className={`w-full text-left border-t-4 pt-2 px-1 transition-colors ${on ? (s === "lost" ? "border-bad" : "border-pg") : past ? "border-ink" : "border-line hover:border-rule"}`}>
                  <p className={`text-sm font-bold ${on ? "" : "text-sub"}`}><span className="text-xs mr-1.5">{s === "lost" ? "—" : String(i + 1).padStart(2, "0")}</span>{STAGE_LABEL[s]}</p>
                  <p className="text-[11px] text-mute leading-snug mt-0.5">{STAGE_DESC[s]}</p>
                </button>
              </form>
            );
          })}
        </div>
        <p className="text-[11px] text-mute mt-3">단계를 눌러 변경합니다.{cu.history[0] && ` 최근 변경: ${fmtDate(cu.history[0].at)} ${STAGE_LABEL[cu.history[0].from_stage as keyof typeof STAGE_LABEL]} → ${STAGE_LABEL[cu.history[0].to_stage as keyof typeof STAGE_LABEL]} (${cu.history[0].changed_by})`}</p>
      </section>

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-6">
          <Card title="컨택 히스토리" aside={<span className="text-xs text-mute">{cu.logs.length}건</span>}>
            <LogForm id={id} />
            <ol className="space-y-4">
              {cu.logs.map((l) => (
                <li key={l.id} className="border-l-4 border-pg pl-4">
                  <p className="text-xs text-mute">{fmtDate(l.at)} · <b className="text-ink">{LOG_METHODS[l.method] ?? l.method}</b> · {l.author_email}</p>
                  <p className="whitespace-pre-wrap text-sm mt-1">{l.body}</p>
                  {l.next_action && <p className="text-xs font-semibold mt-1">→ 다음: {l.next_action}{l.next_action_due ? ` (${new Date(l.next_action_due).toLocaleDateString("ko-KR")})` : ""}</p>}
                </li>
              ))}
              {cu.logs.length === 0 && <li className="text-sm text-mute">아직 컨택 기록이 없습니다.</li>}
            </ol>
          </Card>

          <Card title="고객사의 벤더" aside={<span className="text-xs text-sub">{cu.vendors.length}곳 중 <b className="text-pg-deep">{matched}곳</b>이 벤더사 관리에 있음</span>}>
            <p className="text-xs text-sub mb-3">이 공장이 쓰고 있는 장비·시스템 업체를 적으면, 벤더사 관리에 등록된 업체와 자동으로 맞춰 봅니다. 매칭된 벤더는 연동 후보로 바로 이어집니다.</p>
            <ul>
              {cu.vendors.map((v) => (
                <li key={v.id} className="flex items-center gap-3 border-b border-line py-2.5">
                  <i className={`inline-block size-2.5 ${v.match ? "bg-pg" : "bg-rule"}`} />
                  <span className="font-bold">{v.vendor_name}</span>
                  {v.match ? (
                    <span className="flex items-center gap-2 text-sm">
                      <span className="text-mute">→</span>
                      <Link href={`/vendors/${v.match.vendor_id}`} className="underline underline-offset-2 hover:text-ink">{v.match.name}</Link>
                      <Badge tone={STATUS_TONE[v.match.status]}>{STATUS_LABEL[v.match.status]}</Badge>
                      {v.match.kind === "partial" && <span className="text-[11px] text-caution font-semibold">이름 부분 일치 — 확인 필요</span>}
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-xs text-mute">벤더사 관리에 없음
                      <Link href={`/vendors/new`} className="text-sub underline underline-offset-2 hover:text-ink">벤더로 등록 →</Link>
                    </span>
                  )}
                  <form action={removeVendorAction.bind(null, id, v.id)} className="ml-auto"><button className="text-xs text-sub hover:text-bad">삭제</button></form>
                </li>
              ))}
              {cu.vendors.length === 0 && <li className="text-sm text-mute py-3">등록된 벤더가 없습니다.</li>}
            </ul>
            <form action={addVendorAction.bind(null, id)} className="mt-4 flex gap-2">
              <input name="vendor_name" required placeholder="업체명 (쉼표로 여러 개, 예: SAIGE, 한국이물검사)" className={`${inputCls} !mt-0`} />
              <button className={`${btnCls} whitespace-nowrap`}>+ 벤더 추가</button>
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="주요 담당자">
            {([1, 2] as const).map((slot) => {
              const p = cu.contacts.find((x) => x.slot === slot);
              return (
                <form key={slot} action={setContactAction.bind(null, id, slot)} className="border-t-2 border-ink pt-3 mb-5 last:mb-0 space-y-1.5">
                  <p className="text-sm font-bold flex justify-between">담당자 {slot}{p?.name && <span className="font-normal text-sub">{p.name} {p.title}</span>}</p>
                  <input name="name" defaultValue={p?.name ?? ""} placeholder="이름" className={inputCls} />
                  <input name="title" defaultValue={p?.title ?? ""} placeholder="부서·직함" className={inputCls} />
                  <input name="email" defaultValue={p?.email ?? ""} placeholder="이메일" className={inputCls} />
                  <input name="phone" defaultValue={p?.phone ?? ""} placeholder="전화" className={inputCls} />
                  <button className={`${ghostBtnCls} mt-1`}>저장</button>
                </form>
              );
            })}
            <p className="text-[11px] text-mute">모든 칸을 비우고 저장하면 담당자가 삭제됩니다.</p>
          </Card>

          <Card title="기본 정보 · 주요 품목">
            <EditCustomerForm id={id} v={{ name: cu.name, website: cu.website, main_items: cu.main_items }} />
          </Card>
        </div>
      </div>

      <Card title="API 키 · MCP 연동용 자격증명" className="mt-6"
        aside={<span className="text-xs text-sub">활성 {creds.filter((k) => k.status === "active").length}개{creds.some((k) => k.status === "active" && (k.expiry === "expired" || k.expiry === "expiring")) && <b className="text-bad"> · 만료 주의</b>}</span>}>
        <CustomerCredentials customerId={id} creds={creds} vendorNames={cu.vendors.map((v) => v.match?.name ?? v.vendor_name)} />
      </Card>
    </>
  );
}
