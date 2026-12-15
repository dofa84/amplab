"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { addCredentialAction, rotateCredentialAction, revokeCredentialAction, type FormState } from "@/app/(app)/customers/actions";
import { AUTH_TYPES, type AuthType, type CredentialRow } from "@/lib/credentialTypes";
import { Badge, btnCls, ghostBtnCls, inputCls } from "./ui";

const fmtD = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : "-");
const EXPIRY = { expired: ["red", "만료됨"], expiring: ["amber", "30일 내 만료"], ok: ["green", "유효"], none: ["stone", "만료일 없음"] } as const;

function useResetOnOk(state: FormState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state?.ok]);
  return ref;
}

function RotateForm({ customerId, cred }: { customerId: string; cred: CredentialRow }) {
  const [state, action, pending] = useActionState<FormState, FormData>(rotateCredentialAction.bind(null, customerId, cred.id), null);
  const ref = useResetOnOk(state);
  const at = AUTH_TYPES[cred.auth_type];
  return (
    <form ref={ref} action={action} className="grid grid-cols-[1fr_1fr_150px_auto] gap-2 items-end mt-2">
      <input name="key" required autoComplete="off" placeholder={`새 ${at.keyLabel}`} className={inputCls} />
      {at.secretLabel ? <input name="secret" required type="password" autoComplete="new-password" placeholder={`새 ${at.secretLabel}`} className={inputCls} /> : <span />}
      <input name="expires_at" type="date" title="새 만료일 (비우면 유지)" className={inputCls} />
      <button disabled={pending} className={`${btnCls} mt-1`}>교체</button>
      {state?.error && <p className="col-span-4 text-sm text-bad">{state.error}</p>}
      {state?.ok && <p className="col-span-4 text-sm text-pg-deep">교체했습니다.</p>}
    </form>
  );
}

export function CustomerCredentials({ customerId, creds, vendorNames }: { customerId: string; creds: CredentialRow[]; vendorNames: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addCredentialAction.bind(null, customerId), null);
  const ref = useResetOnOk(state);
  const [auth, setAuth] = useState<AuthType>("key_secret");
  const at = AUTH_TYPES[auth];
  const [open, setOpen] = useState(creds.length === 0);
  useEffect(() => { if (state?.ok) setOpen(false); }, [state?.ok]);

  return (
    <div>
      <p className="text-xs text-sub mb-4">판틀 AI가 허브(MCP)를 통해 이 고객사의 장비 데이터를 읽을 때, 허브가 고객사 대신 벤더 시스템을 호출하는 데 쓰는 키입니다.
        <b className="text-ink"> 저장하면 암호화되고 끝 4자리만 볼 수 있습니다.</b> 원문은 다시 조회할 수 없고 교체만 됩니다.</p>

      <ul className="space-y-3 mb-4">
        {creds.map((k) => {
          const [tone, label] = EXPIRY[k.expiry];
          const at = AUTH_TYPES[k.auth_type];
          return (
            <li key={k.id} className={`bg-field border border-line rounded-sm p-4 ${k.status === "revoked" ? "opacity-50" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-[15px]">{k.vendor_name}</b>
                <Badge>{k.environment}</Badge>
                <Badge tone="blue">{at.label}</Badge>
                {k.status === "revoked" ? <Badge tone="red">폐기됨 {fmtD(k.revoked_at)}</Badge> : <Badge tone={tone}>{label}</Badge>}
                {k.status === "active" && (
                  <form action={revokeCredentialAction.bind(null, customerId, k.id)} className="ml-auto"
                    onSubmit={(e) => { if (!confirm(`${k.vendor_name} 키를 폐기할까요? 되돌릴 수 없습니다.`)) e.preventDefault(); }}>
                    <button className={ghostBtnCls}>폐기</button>
                  </form>
                )}
              </div>
              <div className="grid grid-cols-4 gap-3 text-xs mt-3 border-t border-line pt-3">
                <div><p className="text-mute">{at.keyLabel}</p><p className="font-mono">{k.key_masked}</p></div>
                <div><p className="text-mute">{at.secretLabel ?? "Secret"}</p><p className="font-mono">{k.secret_masked ?? "-"}</p></div>
                <div><p className="text-mute">만료일 / 교체일</p><p>{fmtD(k.expires_at)} / {fmtD(k.rotated_at)}</p></div>
                <div><p className="text-mute">고객 동의</p><p>{fmtD(k.consent_at)}{k.consent_by ? ` · ${k.consent_by}` : ""}</p></div>
                <div className="col-span-2"><p className="text-mute">Base URL</p><p className="font-mono break-all">{k.base_url ?? "-"}</p></div>
                {k.token_url && <div><p className="text-mute">Token URL · Scope</p><p className="font-mono break-all">{k.token_url}{k.scopes ? ` · ${k.scopes}` : ""}</p></div>}
                <div><p className="text-mute">등록</p><p>{fmtD(k.created_at)} · {k.created_by ?? "-"}</p></div>
                {k.memo && <div className="col-span-4"><p className="text-mute">메모</p><p>{k.memo}</p></div>}
              </div>
              {k.status === "active" && (
                <details className="mt-2">
                  <summary className="text-xs cursor-pointer text-sub hover:text-ink">키 교체</summary>
                  <RotateForm customerId={customerId} cred={k} />
                </details>
              )}
            </li>
          );
        })}
        {creds.length === 0 && <li className="text-sm text-mute">등록된 키가 없습니다.</li>}
      </ul>

      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={ghostBtnCls}>+ 키 등록</button>
      ) : (
        <form ref={ref} action={action} className="border-t-2 border-ink pt-4 grid grid-cols-4 gap-3">
          <label className="text-sm font-medium col-span-2">대상 벤더/시스템 *
            <input name="vendor_name" required list="cust-vendors" placeholder="예: SAIGE" className={inputCls} />
            <datalist id="cust-vendors">{vendorNames.map((n) => <option key={n} value={n} />)}</datalist>
          </label>
          <label className="text-sm font-medium">환경
            <select name="environment" className={inputCls}><option value="prod">prod (운영)</option><option value="sandbox">sandbox (테스트)</option></select>
          </label>
          <label className="text-sm font-medium">인증 방식 *
            <select name="auth_type" value={auth} onChange={(e) => setAuth(e.target.value as AuthType)} className={inputCls}>
              {Object.entries(AUTH_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium col-span-2">Base URL<input name="base_url" type="url" placeholder="https://api.vendor.com/v1" className={inputCls} /></label>
          <label className="text-sm font-medium">{at.keyLabel} *<input name="key" required autoComplete="off" className={`${inputCls} font-mono`} /></label>
          {at.secretLabel
            ? <label className="text-sm font-medium">{at.secretLabel} *<input name="secret" required type="password" autoComplete="new-password" className={`${inputCls} font-mono`} /></label>
            : <span />}
          {at.token && <>
            <label className="text-sm font-medium col-span-2">Token URL *<input name="token_url" required type="url" placeholder="https://auth.vendor.com/oauth/token" className={inputCls} /></label>
            <label className="text-sm font-medium col-span-2">Scope<input name="scopes" placeholder="예: read:inspection" className={inputCls} /></label>
          </>}
          <label className="text-sm font-medium">만료일<input name="expires_at" type="date" className={inputCls} /></label>
          <label className="text-sm font-medium">고객 동의일 *<input name="consent_at" required type="date" className={inputCls} /></label>
          <label className="text-sm font-medium col-span-2">동의한 고객 측 담당자<input name="consent_by" placeholder="예: 박안전 과장 (메일 회신으로 동의)" className={inputCls} /></label>
          <label className="text-sm font-medium col-span-4">메모<input name="memo" placeholder="예: 고객 명의 계정, 읽기 전용 권한으로 발급받음" className={inputCls} /></label>
          <div className="col-span-4 flex items-center gap-3">
            <button disabled={pending} className={btnCls}>{pending ? "저장 중…" : "암호화해서 저장"}</button>
            {creds.length > 0 && <button type="button" onClick={() => setOpen(false)} className="text-xs text-sub underline underline-offset-2">닫기</button>}
            {state?.error && <span className="text-sm text-bad">{state.error}</span>}
          </div>
        </form>
      )}
    </div>
  );
}
