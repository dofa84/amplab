"use client";
import { useActionState, useEffect, useRef } from "react";
import { createCustomerAction, updateCustomerAction, addLogAction, type FormState } from "@/app/(app)/customers/actions";
import { areaCls, btnCls, inputCls } from "./ui";

const Err = ({ s }: { s: FormState }) => (s?.error ? <p className="text-sm text-bad">{s.error}</p> : null);

function BasicFields({ v }: { v?: { name?: string; website?: string | null; main_items?: string | null } }) {
  return (
    <>
      <label className="text-sm font-medium">고객사명 *<input name="name" required defaultValue={v?.name} className={inputCls} /></label>
      <label className="text-sm font-medium">웹사이트<input name="website" defaultValue={v?.website ?? ""} placeholder="https://" className={inputCls} /></label>
      <label className="text-sm font-medium col-span-2">주요 품목<textarea name="main_items" rows={2} defaultValue={v?.main_items ?? ""} placeholder="예: 냉동만두, 포장김치, 컵밥" className={areaCls} /></label>
    </>
  );
}

export function NewCustomerForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createCustomerAction, null);
  return (
    <form action={action} className="grid grid-cols-2 gap-5">
      <BasicFields />
      {([1, 2] as const).map((slot) => (
        <fieldset key={slot} className="border-t-2 border-ink pt-3 grid grid-cols-2 gap-2">
          <legend className="sr-only">주요 담당자 {slot}</legend>
          <p className="col-span-2 text-sm font-bold">주요 담당자 {slot}</p>
          <input name={`c${slot}_name`} placeholder="이름" className={inputCls} />
          <input name={`c${slot}_title`} placeholder="부서·직함" className={inputCls} />
          <input name={`c${slot}_email`} placeholder="이메일" className={inputCls} />
          <input name={`c${slot}_phone`} placeholder="전화" className={inputCls} />
        </fieldset>
      ))}
      <div className="col-span-2 flex items-center gap-3"><button disabled={pending} className={btnCls}>등록 (MQL로 시작)</button><Err s={state} /></div>
    </form>
  );
}

export function EditCustomerForm({ id, v }: { id: string; v: { name: string; website: string | null; main_items: string | null } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateCustomerAction.bind(null, id), null);
  return (
    <form action={action} className="grid grid-cols-2 gap-4">
      <BasicFields v={v} />
      <div className="col-span-2 flex items-center gap-3"><button disabled={pending} className={btnCls}>저장</button><Err s={state} /></div>
    </form>
  );
}

export function LogForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addLogAction.bind(null, id), null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state === null && !pending) ref.current?.reset(); }, [state, pending]);
  return (
    <form ref={ref} action={action} className="grid grid-cols-4 gap-2 mb-5">
      <select name="method" className={inputCls}><option value="call">전화</option><option value="email">이메일</option><option value="meeting">미팅</option><option value="other">기타</option></select>
      <input name="next_action" placeholder="다음 액션 (예: 데모 일정 확정)" className={`${inputCls} col-span-2`} />
      <input name="next_action_due" type="date" className={inputCls} />
      <textarea name="body" required rows={3} placeholder="컨택 내용 — 누구와, 무엇을, 고객 반응" className={`${areaCls} col-span-3`} />
      <div className="self-end space-y-1"><button disabled={pending} className={`${btnCls} w-full`}>기록 추가</button><Err s={state} /></div>
    </form>
  );
}
