import { signIn } from "./actions";
import { Logo } from "@/components/Logo";
import { btnCls, inputCls } from "@/components/ui";

const MESSAGES: Record<string, string> = {
  invalid: "이메일 또는 비밀번호가 올바르지 않습니다.",
  not_operator: "운영자로 등록되지 않은 계정입니다.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-md">
        <div className="border-t-4 border-ink pt-6 mb-8">
          <Logo size="lg" />
          <p className="mt-6 text-[26px] font-bold leading-snug tracking-tight">
            <span className="mark">흩어진</span> 장비 데이터,<br /><span className="mark">하나의</span> API로
          </p>
          <p className="mt-2 text-sm text-sub">비전검사·이물 검출 벤더를 발굴하고, 연결하고, MES AI에 공급합니다.</p>
        </div>
        <form action={signIn} className="bg-surface rounded-md p-7 space-y-4">
          {error && <p className="text-sm text-bad border-l-4 border-bad bg-field px-3 py-2">{MESSAGES[error] ?? "로그인할 수 없습니다."}</p>}
          <label className="block text-sm font-medium">이메일
            <input name="email" type="email" required className={inputCls} />
          </label>
          <label className="block text-sm font-medium">비밀번호
            <input name="password" type="password" required className={inputCls} />
          </label>
          <button className={`${btnCls} w-full !h-11`}>로그인 →</button>
        </form>
        <p className="mt-4 flex items-center gap-2 text-xs text-sub"><i className="inline-block size-2 bg-pg" />입사 과제 컨셉 데모 · 판틀 공식 제품 아님</p>
      </div>
    </main>
  );
}
