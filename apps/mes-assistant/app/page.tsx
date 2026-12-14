import { hub } from "@/lib/server";
import { Chat } from "@/components/Chat";

export const dynamic = "force-dynamic";

export default async function Page() {
  let factories: { id: string; name: string; lines: { id: string; name: string }[] }[] = [];
  let error: string | null = null;
  try {
    const c = hub();
    const f = (await c.get("/api/v1/factories")).body as { data: { id: string; name: string }[] };
    factories = await Promise.all(f.data.map(async (x) => ({
      ...x, lines: ((await c.get(`/api/v1/factories/${x.id}/lines`)).body as { data: { id: string; name: string }[] }).data,
    })));
  } catch (e) {
    error = e instanceof Error ? e.message : "허브에 연결할 수 없습니다";
  }
  return (
    <main className="min-h-screen flex flex-col max-w-4xl mx-auto px-6">
      <header className="mt-8 border-t-4 border-ink pt-5 pb-6 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <span className="relative size-9 bg-ink"><i className="absolute right-0 top-0 size-1/3 bg-pg" /></span>
          <div className="leading-tight">
            <p className="text-[10px] font-bold tracking-[0.25em] text-sub">CONCEPT DEMO</p>
            <h1 className="text-xl font-bold"><span className="mark">MES AI</span> 어시스턴트</h1>
          </div>
        </div>
        <p className="flex items-center gap-2 text-xs text-sub"><i className="inline-block size-2 bg-pg" />판틀 공식 제품 아님 · 입사 과제 컨셉 데모</p>
      </header>
      {error ? <p className="border-l-4 border-bad bg-surface p-4 text-sm">허브 연결 오류: {error}</p> : <Chat factories={factories} />}
    </main>
  );
}
