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
    <main className="min-h-screen flex flex-col max-w-4xl mx-auto px-4">
      <header className="py-4 flex items-center justify-between">
        <div>
          <p className="text-[10px] tracking-[0.3em] text-slate-500">CONCEPT DEMO</p>
          <h1 className="text-lg font-semibold">MES AI 어시스턴트</h1>
        </div>
        <p className="text-xs bg-white border rounded px-2 py-1 text-slate-600">판틀 공식 제품 아님 · 입사 과제 컨셉 데모</p>
      </header>
      {error ? <p className="bg-red-50 text-red-800 rounded p-4 text-sm">허브 연결 오류: {error}</p> : <Chat factories={factories} />}
    </main>
  );
}
