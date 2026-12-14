import { signIn } from "./actions";

const MESSAGES: Record<string, string> = {
  invalid: "이메일 또는 비밀번호가 올바르지 않습니다.",
  not_operator: "운영자로 등록되지 않은 계정입니다.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <form action={signIn} className="w-full max-w-sm bg-white border border-stone-200 rounded-xl p-8 space-y-4">
        <div>
          <p className="text-xs tracking-widest text-stone-500">AMPLAB</p>
          <h1 className="text-xl font-semibold">벤더 API 허브</h1>
        </div>
        {error && <p className="text-sm text-red-700 bg-red-50 rounded p-2">{MESSAGES[error] ?? "로그인할 수 없습니다."}</p>}
        <label className="block text-sm">이메일
          <input name="email" type="email" required className="mt-1 w-full border rounded px-3 py-2" />
        </label>
        <label className="block text-sm">비밀번호
          <input name="password" type="password" required className="mt-1 w-full border rounded px-3 py-2" />
        </label>
        <button className="w-full bg-stone-900 text-white rounded py-2">로그인</button>
        <p className="text-xs text-stone-500">입사 과제 데모 · 판틀 공식 제품 아님</p>
      </form>
    </main>
  );
}
