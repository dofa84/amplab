"use client";
import { useActionState, useState } from "react";
import { issueKeyAction, type IssueState } from "@/app/(app)/self-api/actions";
import { btnCls, ghostBtnCls, inputCls } from "./ui";

export function IssueKeyForm({ tenants }: { tenants: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<IssueState, FormData>(issueKeyAction, null);
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <form action={action} className="grid grid-cols-[1fr_1fr_auto_auto] items-end gap-3">
        <label className="text-sm font-medium">발급 대상(고객사)
          <select name="tenant_id" className={inputCls}>{tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        </label>
        <label className="text-sm font-medium">키 이름
          <input name="name" required placeholder="예: 판틀 AI 운영" className={inputCls} />
        </label>
        <fieldset className="text-sm flex gap-3 h-9 items-center">
          <label className="flex items-center gap-1.5"><input type="checkbox" name="scopes" value="read:master" defaultChecked className="accent-[#2a2f34]" />read:master</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" name="scopes" value="read:inspection" defaultChecked className="accent-[#2a2f34]" />read:inspection</label>
        </fieldset>
        <button disabled={pending} className={btnCls}>{pending ? "발급 중…" : "+ 키 발급"}</button>
      </form>
      {state?.error && <p className="mt-3 text-sm text-bad">{state.error}</p>}
      {state?.plaintext && (
        <div className="mt-4 border-l-4 border-pg bg-field px-4 py-3">
          <p className="text-sm font-bold">{state.name} 키가 발급되었습니다. 지금만 표시됩니다.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 font-mono text-sm bg-paper px-2 py-1.5 rounded-sm select-all">{state.plaintext}</code>
            <button type="button" className={ghostBtnCls}
              onClick={() => { navigator.clipboard.writeText(state.plaintext!); setCopied(true); }}>{copied ? "복사됨" : "복사"}</button>
          </div>
          <p className="mt-1 text-[11px] text-mute">허브에는 SHA-256 해시만 저장됩니다. 분실하면 폐기 후 재발급하세요.</p>
        </div>
      )}
    </div>
  );
}
