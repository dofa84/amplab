import Link from "next/link";
import { asOperator } from "@/lib/session";
import { listCustomers, STAGES, STAGE_LABEL, STAGE_DESC, type Stage } from "@/lib/customers";
import { ButtonLink, PageHeader, fmtDate, inputCls, ghostBtnCls, tableCls, thCls, tdCls, trCls } from "@/components/ui";
import { StageBadge } from "@/components/StageBadge";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ stage?: string; q?: string }> }) {
  const sp = await searchParams;
  const all = await asOperator((c) => listCustomers(c, { q: sp.q }));
  const rows = sp.stage ? all.filter((x) => x.stage === sp.stage) : all;
  const count = (s: Stage) => all.filter((x) => x.stage === s).length;
  const href = (s?: string) => `/customers?${new URLSearchParams({ ...(s ? { stage: s } : {}), ...(sp.q ? { q: sp.q } : {}) })}`;
  const funnel = STAGES.filter((s) => s !== "lost");

  return (
    <>
      <PageHeader no="01" mark="고객사" title="관리" sub="판틀을 도입할 식품 공장의 영업 단계·담당자·컨택 기록, 그리고 그 공장이 쓰는 벤더"
        action={<ButtonLink href="/customers/new">+ 고객사 등록</ButtonLink>} />

      {/* Funnel: MQL → SAL → SQL → 계약 */}
      <div className="grid grid-cols-4 gap-0 mb-6 bg-surface rounded-md overflow-hidden">
        {funnel.map((s, i) => (
          <Link key={s} href={href(s)} className={`relative px-5 py-4 border-r border-line last:border-0 hover:bg-field ${sp.stage === s ? "bg-field" : ""}`}>
            <p className="text-xs text-sub flex items-center gap-1.5"><span className="font-bold text-ink">{String(i + 1).padStart(2, "0")}</span>{STAGE_DESC[s]}</p>
            <p className="mt-1 flex items-baseline gap-2"><span className={`text-xl font-bold ${sp.stage === s ? "mark" : ""}`}>{STAGE_LABEL[s]}</span><span className="text-2xl font-bold">{count(s)}</span></p>
            {i < funnel.length - 1 && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-rule">→</span>}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <nav className="flex gap-5 text-[15px]">
          <Link href={href()} className={!sp.stage ? "font-bold" : "text-sub hover:text-ink"}><span className={!sp.stage ? "mark" : ""}>전체</span> <span className="text-mute">{all.length}</span></Link>
          <Link href={href("lost")} className={sp.stage === "lost" ? "font-bold" : "text-sub hover:text-ink"}><span className={sp.stage === "lost" ? "mark" : ""}>{STAGE_LABEL.lost}</span> <span className="text-mute">{count("lost")}</span></Link>
        </nav>
        <form className="flex gap-2">
          {sp.stage && <input type="hidden" name="stage" value={sp.stage} />}
          <input name="q" defaultValue={sp.q} placeholder="고객사명·주요 품목 검색" className={`${inputCls} !mt-0 w-64`} />
          <button className={`${ghostBtnCls} !h-9 whitespace-nowrap`}>검색</button>
        </form>
      </div>

      <div className="overflow-x-auto">
        <table className={tableCls}>
          <thead><tr>{["고객사", "주요 품목", "주요 담당자", "사용 중인 벤더", "최근 컨택", "단계"].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className={trCls}>
                <td className={`${tdCls} min-w-36`}><Link href={`/customers/${x.id}`} className="font-bold hover:underline underline-offset-2">{x.name}</Link></td>
                <td className={`${tdCls} max-w-64 text-sub`}>{x.main_items ?? "-"}</td>
                <td className={`${tdCls} text-sub whitespace-nowrap`}>{[x.contact1, x.contact2].filter(Boolean).join(", ") || "-"}</td>
                <td className={tdCls}>
                  {x.vendor_count === 0 ? <span className="text-mute">-</span> : (
                    <span className="text-sm">{x.vendor_count}곳 중 <b className={x.matched_count ? "text-pg-deep" : ""}>{x.matched_count}곳 매칭</b></span>
                  )}
                  {x.matches.length > 0 && <p className="text-xs text-mute mt-0.5">{[...new Set(x.matches.map((m) => m.name))].join(", ")}</p>}
                </td>
                <td className={`${tdCls} text-xs text-sub whitespace-nowrap`}>{fmtDate(x.last_log_at)}</td>
                <td className={tdCls}><StageBadge stage={x.stage} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="px-3 py-12 text-center text-mute">해당하는 고객사가 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
