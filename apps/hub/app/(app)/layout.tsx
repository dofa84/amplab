export const dynamic = "force-dynamic";
import { requireOperator } from "@/lib/session";
import { signOut } from "@/app/login/actions";
import { NavLink } from "@/components/NavLink";
import { Logo } from "@/components/Logo";

const NAV = [
  { href: "/customers", label: "고객사 관리" },
  { href: "/vendors", label: "벤더사 관리" },
  { href: "/partners", label: "협력사 API 관리" },
  { href: "/self-api", label: "자체 API 관리" },
  { href: "/keywords", label: "검색 키워드" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const op = await requireOperator();
  return (
    <div className="min-h-screen flex">
      <aside className="w-64 shrink-0 border-r border-line px-7 py-8 flex flex-col sticky top-0 h-screen">
        <Logo />
        <nav className="mt-10 border-t border-rule flex-1">
          {NAV.map((n, i) => <NavLink key={n.href} href={n.href} no={String(i + 1).padStart(2, "0")} label={n.label} />)}
        </nav>
        <div className="text-xs text-sub space-y-2 border-t border-rule pt-4">
          <p className="truncate font-medium text-ink">{op.email}</p>
          <p className="text-mute">{op.role === "admin" ? "관리자" : "영업"}</p>
          <form action={signOut}><button className="text-sub underline underline-offset-2 hover:text-ink">로그아웃</button></form>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 px-12 pt-5 text-xs text-sub">
          <i className="inline-block size-2 bg-pg" />시뮬레이션 데이터 포함 · 입사 과제 컨셉 데모 (판틀 공식 제품 아님)
        </div>
        <main className="px-12 pt-6 pb-16 max-w-[1200px]">{children}</main>
      </div>
    </div>
  );
}
