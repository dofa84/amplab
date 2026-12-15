import { asOperator } from "@/lib/session";
import { ensureDefaultSources, listSources, listKeywords, listRuns, nextRuns, searchUrl, SCHEDULE_LABEL } from "@/lib/search";
import { Badge, Card, PageHeader, Stat, fmtDate } from "@/components/ui";
import { AddKeywordForm, AddSourceForm } from "@/components/AddForms";
import { toggleSourceAction, deleteSourceAction, toggleKeywordAction, deleteKeywordAction } from "./actions";

const fmtRun = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" });
const linkBtn = "text-xs text-sub hover:text-ink underline-offset-2 hover:underline";

export default async function KeywordsPage() {
  const { sources, keywords, runs } = await asOperator(async (c) => {
    await ensureDefaultSources(c);
    return { sources: await listSources(c), keywords: await listKeywords(c), runs: await listRuns(c) };
  });
  const activeS = sources.filter((s) => s.active), activeK = keywords.filter((k) => k.active);
  const next = nextRuns(new Date(), 2);

  return (
    <>
      <PageHeader no="05" mark="검색" title="키워드" sub="등록한 키워드를 검색 매체에서 주기적으로 찾아, 새 업체를 벤더사 관리에 '검토' 상태로 올립니다." />

      <section className="bg-ink text-paper rounded-md px-7 py-6 mb-6 grid grid-cols-[1.4fr_1fr_1fr] gap-8 items-center">
        <div>
          <p className="flex items-center gap-2 text-xs text-rule"><i className="inline-block size-2 bg-pg" />자동 검색 일정</p>
          <p className="text-2xl font-bold mt-1"><span className="bg-pg text-ink px-1">주 2회</span> 자동 검색</p>
          <p className="text-sm text-rule mt-1">{SCHEDULE_LABEL}</p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-caution"><i className="inline-block size-1.5 bg-caution" />데모: 일정·대상만 설정됨 · 실행 엔진(검색 API) 연결 전</p>
        </div>
        <div>
          <p className="text-xs text-rule">다음 실행</p>
          {next.map((d, i) => <p key={i} className={i === 0 ? "text-lg font-bold" : "text-sm text-rule"}>{fmtRun(d)}</p>)}
        </div>
        <div>
          <p className="text-xs text-rule">회당 검색 범위</p>
          <p className="text-lg font-bold">{activeK.length} 키워드 × {activeS.length} 매체 = {activeK.length * activeS.length}건</p>
          <p className="text-xs text-rule">중복 업체는 도메인·업체명으로 제외</p>
        </div>
      </section>

      <div className="grid grid-cols-4 gap-4 mb-6">
        <Stat label="활성 키워드" value={activeK.length} note={`전체 ${keywords.length}개`} />
        <Stat label="활성 검색 매체" value={activeS.length} note={`전체 ${sources.length}개`} />
        <Stat label="최근 실행" value={runs[0] ? fmtDate(runs[0].started_at) : "-"} note={runs[0] ? `신규 ${runs[0].new_count} · 중복 ${runs[0].dup_count}` : "아직 실행 기록 없음"} />
        <Stat label="신규 업체 처리" value="검토" note="자동검색·미검증 표시로 등록" accent />
      </div>

      <div className="grid grid-cols-2 gap-6 mb-6">
        <Card title="검색 매체" aside={<span className="text-xs text-mute">{activeS.length}개 사용 중</span>}>
          <ul>
            {sources.map((s) => (
              <li key={s.id} className={`flex items-center gap-3 border-b border-line py-3 ${s.active ? "" : "opacity-50"}`}>
                <i className={`inline-block size-2.5 ${s.active ? "bg-pg" : "bg-rule"}`} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold flex items-center gap-2">{s.name}{s.is_default && <Badge>기본</Badge>}</p>
                  <p className="text-xs text-mute truncate">{s.kind === "site" ? `Google 사이트 검색 · ${decodeURIComponent(s.url_template).match(/site:([^\s]+)/)?.[1] ?? ""}` : s.url_template}</p>
                </div>
                <form action={toggleSourceAction.bind(null, s.id)}><button className={linkBtn}>{s.active ? "끄기" : "켜기"}</button></form>
                {!s.is_default && <form action={deleteSourceAction.bind(null, s.id)}><button className={`${linkBtn} hover:text-bad`}>삭제</button></form>}
              </li>
            ))}
          </ul>
          <AddSourceForm />
        </Card>

        <Card title="검색 키워드" aside={<span className="text-xs text-mute">{activeK.length}개 사용 중</span>}>
          <ul>
            {keywords.map((k) => (
              <li key={k.id} className={`border-b border-line py-3 ${k.active ? "" : "opacity-50"}`}>
                <div className="flex items-center gap-3">
                  <i className={`inline-block size-2.5 ${k.active ? "bg-pg" : "bg-rule"}`} />
                  <p className="flex-1 font-bold">{k.keyword}</p>
                  <form action={toggleKeywordAction.bind(null, k.id)}><button className={linkBtn}>{k.active ? "끄기" : "켜기"}</button></form>
                  <form action={deleteKeywordAction.bind(null, k.id)}><button className={`${linkBtn} hover:text-bad`}>삭제</button></form>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 pl-5 text-xs">
                  <span className="text-mute">지금 검색해 보기</span>
                  {activeS.map((s) => (
                    <a key={s.id} href={searchUrl(s.url_template, k.keyword)} target="_blank" rel="noreferrer" className="text-sub hover:text-ink hover:underline underline-offset-2">{s.name} ↗</a>
                  ))}
                </div>
              </li>
            ))}
            {keywords.length === 0 && <li className="py-8 text-center text-sm text-mute">등록된 키워드가 없습니다.</li>}
          </ul>
          <AddKeywordForm />
        </Card>
      </div>

      <Card title="실행 기록">
        {runs.length === 0
          ? <p className="text-sm text-mute py-4">실행 엔진(검색 API) 연결 전이라 실행 기록이 없습니다. 연결 후 {SCHEDULE_LABEL}에 실행됩니다. 지금은 키워드별 &lsquo;지금 검색해 보기&rsquo; 링크로 확인하세요.</p>
          : (
            <ul className="text-sm">{runs.map((r) => (
              <li key={r.id} className="flex gap-6 border-b border-line py-2">
                <span>{fmtDate(r.started_at)}</span><span>신규 <b>{r.new_count}</b></span><span className="text-sub">중복 {r.dup_count}</span>
              </li>))}
            </ul>
          )}
      </Card>
    </>
  );
}
