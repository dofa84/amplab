export const dynamic = "force-dynamic";
import Link from "next/link";
import { requireOperator } from "@/lib/session";
import { signOut } from "@/app/login/actions";

const NAV = [
  { href: "/vendors", label: "벤더사 관리" },
  { href: "/partners", label: "협력사 API 관리" },
  { href: "/self-api", label: "자체 API 관리" },
  { href: "/keywords", label: "검색 키워드" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const op = await requireOperator();
  return (
    <div className="min-h-screen flex">
      <aside className="w-56 shrink-0 bg-stone-900 text-stone-100 p-5 flex flex-col">
        <p className="text-[10px] tracking-[0.3em] text-stone-400">AMPLAB</p>
        <p className="font-semibold mb-8">벤더 API 허브</p>
        <nav className="space-y-1 flex-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="block rounded px-3 py-2 text-sm hover:bg-stone-800">{n.label}</Link>
          ))}
        </nav>
        <div className="text-xs text-stone-400 space-y-2">
          <p className="truncate">{op.email} · {op.role}</p>
          <form action={signOut}><button className="underline">로그아웃</button></form>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <div className="bg-amber-100 text-amber-900 text-xs px-6 py-1.5">
          시뮬레이션 데이터 포함 · 입사 과제 컨셉 데모 (판틀 공식 제품 아님)
        </div>
        <main className="p-6 max-w-6xl">{children}</main>
      </div>
    </div>
  );
}
