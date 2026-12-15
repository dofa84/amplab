"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import type { Draft } from "@/lib/proposals";
import { mailtoHref } from "@/lib/proposals";
import { recordProposalAction } from "@/app/(app)/proposalActions";
import { areaCls, btnCls, ghostBtnCls, inputCls } from "./ui";

export type Attachment = { name: string; size: number; href: string };

export function ProposalComposer({ kind, id, draft, from, backHref, backLabel, attachment }:
  { kind: "vendor" | "customer"; id: string; draft: Draft; from: string; backHref: string; backLabel: string; attachment: Attachment }) {
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [picked, setPicked] = useState<string[]>(draft.to.map((r) => r.email));
  const [sent, setSent] = useState(false);
  const [attach, setAttach] = useState(true);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const to = draft.to.filter((r) => picked.includes(r.email));
  const edited = subject !== draft.subject || body !== draft.body;

  if (sent) {
    return (
      <section className="border-l-4 border-pg bg-surface px-6 py-5">
        <p className="text-lg font-bold">제안 메일을 컨택 기록에 저장했습니다.</p>
        <p className="text-sm text-sub mt-1"><b className="text-bad">데모 환경이라 실제로 발송되지 않았습니다.</b> 받는 사람: {to.map((r) => r.email).join(", ") || "-"} · 첨부: {attach ? attachment.name : "없음"}</p>
        {attach && <p className="text-xs text-sub mt-1">&lsquo;메일 앱에서 열기&rsquo;는 첨부를 넘길 수 없습니다. 메일 앱에서 보낼 땐 {attachment.name} 파일을 내려받아 직접 첨부하세요.</p>}
        <div className="flex gap-2 mt-4">
          <Link href={backHref} className={btnCls}>{backLabel}로 돌아가기 →</Link>
          <a href={mailtoHref(to, subject, body)} className={ghostBtnCls}>내 메일 앱에서 실제로 보내기</a>
        </div>
      </section>
    );
  }

  return (
    <div className="bg-surface rounded-md">
      <div className="flex items-center justify-between border-b border-rule px-6 py-3">
        <p className="flex items-center gap-2 text-sm font-bold"><i className="inline-block size-2.5 bg-ink" />새 메일</p>
        <p className="flex items-center gap-1.5 text-[11px] text-sub"><i className="inline-block size-2 bg-caution" />본문은 등록된 정보로 자동 작성된 초안입니다 (템플릿 · LLM 미연결)</p>
      </div>
      <div className="px-6 py-4 space-y-3 text-sm">
        <div className="grid grid-cols-[72px_1fr] items-center gap-3">
          <span className="text-sub">보내는 사람</span><span className="font-medium">{from}</span>
        </div>
        <div className="grid grid-cols-[72px_1fr] items-start gap-3">
          <span className="text-sub pt-1">받는 사람</span>
          <div className="flex flex-wrap gap-2">
            {draft.to.map((r) => {
              const on = picked.includes(r.email);
              return (
                <button key={r.email} type="button" onClick={() => setPicked(on ? picked.filter((e) => e !== r.email) : [...picked, r.email])}
                  className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-xs ${on ? "border-ink bg-field font-semibold" : "border-line text-mute line-through"}`}>
                  <i className={`inline-block size-2 ${on ? "bg-pg" : "bg-rule"}`} />{r.name} &lt;{r.email}&gt;
                </button>
              );
            })}
            {draft.to.length === 0 && <span className="text-bad text-xs pt-1">이메일이 등록된 담당자가 없습니다. 담당자 정보를 먼저 입력하세요.</span>}
            {draft.missing.length > 0 && <span className="text-[11px] text-mute pt-1.5">이메일 없음: {draft.missing.join(", ")}</span>}
          </div>
        </div>
        <label className="grid grid-cols-[72px_1fr] items-center gap-3">
          <span className="text-sub">제목</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={`${inputCls} !mt-0 font-semibold`} />
        </label>
        <div className="grid grid-cols-[72px_1fr] items-center gap-3">
          <span className="text-sub">첨부</span>
          {attach ? (
            <span className="inline-flex w-fit items-center gap-2 rounded-sm border border-ink bg-field px-2 py-1 text-xs">
              <i className="inline-block bg-bad px-1 text-[9px] font-bold leading-4 text-white not-italic">PDF</i>
              <a href={attachment.href} target="_blank" rel="noopener" className="font-semibold underline underline-offset-2">{attachment.name}</a>
              <span className="text-mute">{Math.round(attachment.size / 1024)}KB · 자동 첨부</span>
              <button type="button" onClick={() => setAttach(false)} aria-label="첨부 빼기" className="text-sub hover:text-bad">✕</button>
            </span>
          ) : (
            <button type="button" onClick={() => setAttach(true)} className="w-fit text-xs text-sub underline underline-offset-2 hover:text-ink">+ {attachment.name} 다시 첨부</button>
          )}
        </div>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={24} className={`${areaCls} leading-relaxed !text-[14px]`} />
      </div>
      <div className="flex items-center gap-2 border-t border-line px-6 py-4">
        <button type="button" disabled={pending || to.length === 0} className={`${btnCls} disabled:opacity-40`}
          onClick={() => start(async () => {
            setErr("");
            const r = await recordProposalAction(kind, id, { to: to.map((x) => x.email), subject, body, attach });
            if ("error" in r) setErr(r.error ?? ""); else setSent(true);
          })}>{pending ? "저장 중…" : "보내기 (데모)"}</button>
        <a href={to.length ? mailtoHref(to, subject, body) : undefined} aria-disabled={to.length === 0}
          className={`${ghostBtnCls} ${to.length ? "" : "pointer-events-none opacity-40"}`}>메일 앱에서 열기</a>
        {edited && <button type="button" onClick={() => { setSubject(draft.subject); setBody(draft.body); }} className="text-xs text-sub underline underline-offset-2 hover:text-ink">초안으로 되돌리기</button>}
        {err && <span className="text-sm text-bad">{err}</span>}
        <span className="ml-auto text-[11px] text-mute">데모: &lsquo;보내기&rsquo;는 실제로 발송하지 않고 컨택 기록에 저장합니다.</span>
      </div>
    </div>
  );
}
