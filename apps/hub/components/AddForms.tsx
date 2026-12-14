"use client";
import { useActionState, useEffect, useRef } from "react";
import { addSourceAction, addKeywordAction, type FormState } from "@/app/(app)/keywords/actions";
import { btnCls, inputCls } from "./ui";

function useResetOnOk(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state?.ok]);
  return ref;
}

export function AddSourceForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addSourceAction, null);
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={action} className="mt-4 pt-4 border-t border-line">
      <div className="grid grid-cols-[1fr_2fr_auto] gap-2 items-end">
        <label className="text-sm font-medium">매체 이름<input name="name" required placeholder="예: 식품저널" className={inputCls} /></label>
        <label className="text-sm font-medium">사이트 주소<input name="url" required placeholder="예: foodnews.co.kr" className={inputCls} /></label>
        <button disabled={pending} className={btnCls}>+ 매체 추가</button>
      </div>
      <p className="text-[11px] text-mute mt-1.5">사이트 주소만 넣으면 Google에서 그 사이트 안을 검색합니다(site:). 검색 결과 URL에 <code className="font-mono">{"{q}"}</code>를 넣으면 그 주소로 바로 검색합니다.</p>
      {state?.error && <p className="text-sm text-bad mt-1">{state.error}</p>}
    </form>
  );
}

export function AddKeywordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addKeywordAction, null);
  const ref = useResetOnOk(state);
  return (
    <form ref={ref} action={action} className="mt-4 pt-4 border-t border-line">
      <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
        <label className="text-sm font-medium">키워드<input name="keyword" required placeholder="예: X-ray 이물 검출기 (쉼표로 여러 개)" className={inputCls} /></label>
        <button disabled={pending} className={btnCls}>+ 키워드 등록</button>
      </div>
      {state?.error && <p className="text-sm text-bad mt-1">{state.error}</p>}
    </form>
  );
}
