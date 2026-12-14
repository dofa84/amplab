import Link from "next/link";
import { asOperator } from "@/lib/session";
import { listVendors, STATUSES, STATUS_LABEL, METHOD_LABEL, ACCESS_LABEL, CATEGORY_LABEL } from "@/lib/vendors";
import { Badge, ButtonLink, PageHeader, STATUS_TONE, inputCls, ghostBtnCls, tableCls, thCls, tdCls, trCls } from "@/components/ui";

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; category?: string }> }) {
  const sp = await searchParams;
  const all = await asOperator((c) => listVendors(c, { q: sp.q, category: sp.category }));
  const rows = sp.status ? all.filter((v) => v.status === sp.status) : all;
  const count = (s: string) => all.filter((v) => v.status === s).length;
  const href = (s?: string) => `/vendors?${new URLSearchParams({ ...(s ? { status: s } : {}), ...(sp.q ? { q: sp.q } : {}), ...(sp.category ? { category: sp.category } : {}) })}`;
  return (
    <>
      <PageHeader no="01" mark="벤더사" title="관리" sub="연동 후보 벤더 발굴·컨택·계약 진행 관리" action={<div className="flex gap-2"><Link href="/vendors/import" className={`${ghostBtnCls} !h-9`}>엑셀 대량 등록</Link><ButtonLink href="/vendors/new">+ 업체 직접 등록</ButtonLink></div>} />
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
          {[{ k: undefined, label: "전체", n: all.length }, ...STATUSES.map((s) => ({ k: s, label: STATUS_LABEL[s], n: count(s) }))].map((t) => {
            const on = sp.status === t.k;
            return (
              <Link key={t.label} href={href(t.k)} className={`pb-1 ${on ? "font-bold text-ink" : "text-sub hover:text-ink"}`}>
                <span className={on ? "mark" : ""}>{t.label}</span> <span className={on ? "text-ink" : "text-mute"}>{t.n}</span>
              </Link>
            );
          })}
        </nav>
        <form className="flex gap-2 text-sm">
          {sp.status && <input type="hidden" name="status" value={sp.status} />}
          <input name="q" defaultValue={sp.q} placeholder="업체명·제품·고객사 검색" className={`${inputCls} !mt-0 w-64`} />
          <select name="category" defaultValue={sp.category ?? ""} className={`${inputCls} !mt-0 w-36`}>
            <option value="">전체 카테고리</option>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className={`${ghostBtnCls} !h-9 whitespace-nowrap`}>검색</button>
        </form>
      </div>
      <div className="overflow-x-auto">
        <table className={tableCls}>
          <thead>
            <tr>{["업체명", "주요 제품", "고객사", "연동 방식", "접근 조건", "상태", "출처"].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} className={trCls}>
                <td className={`${tdCls} min-w-40`}><Link href={`/vendors/${v.id}`} className="font-bold hover:underline underline-offset-2">{v.name}</Link>
                  <div className="text-xs text-mute mt-0.5">{v.categories.map((c) => CATEGORY_LABEL[c] ?? c).join(", ")}</div></td>
                <td className={`${tdCls} max-w-72 text-sub`}>{v.main_products ?? "-"}</td>
                <td className={`${tdCls} max-w-52 text-sub`}>{v.known_customers ?? "-"}</td>
                <td className={tdCls}><div className="flex flex-wrap gap-1">{v.integration_methods.map((m) => <Badge key={m}>{METHOD_LABEL[m]}</Badge>)}</div></td>
                <td className={`${tdCls} whitespace-nowrap`}>{ACCESS_LABEL[v.access_condition]}</td>
                <td className={tdCls}><Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge></td>
                <td className={tdCls}>{v.source === "auto_search"
                  ? <Badge tone={v.verified ? "blue" : "amber"}>자동검색{v.verified ? "" : "·미검증"}</Badge>
                  : <Badge>직접 입력</Badge>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-12 text-center text-mute">해당하는 업체가 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
