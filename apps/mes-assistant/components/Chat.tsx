"use client";
import { useState } from "react";
import { PRESETS, type Answer, type PresetId } from "@/lib/questions";

type Factory = { id: string; name: string; lines: { id: string; name: string }[] };
type Msg = { role: "user"; text: string } | { role: "bot"; a: Answer } | { role: "err"; text: string };

function Bars({ data }: { data: { x: string; y: number }[] }) {
  const max = Math.max(...data.map((d) => d.y), 0.0001);
  const w = Math.max(4, Math.min(48, Math.floor(640 / data.length) - 2));
  return (
    <div className="flex items-end gap-[2px] h-28 overflow-x-auto pt-2">
      {data.map((d) => (
        <div key={d.x} title={`${d.x}: ${d.y}`} className="flex flex-col items-center shrink-0" style={{ width: w }}>
          <div className="w-full bg-sky-600 rounded-t" style={{ height: `${(d.y / max) * 88}px` }} />
          {data.length <= 12 && <span className="text-[9px] text-slate-500 truncate w-full text-center">{d.x}</span>}
        </div>
      ))}
    </div>
  );
}

function AnswerView({ a }: { a: Answer }) {
  const cols = a.table[0] ? Object.keys(a.table[0]) : [];
  return (
    <div className="space-y-3">
      <div className="flex gap-1">
        <span className="text-[10px] bg-slate-100 text-slate-600 rounded px-1.5">응답 문장은 템플릿, 데이터는 허브 API 실조회</span>
        {a.simulated && <span className="text-[10px] bg-amber-100 text-amber-900 rounded px-1.5">시뮬레이션 데이터</span>}
      </div>
      <p className="leading-relaxed">{a.text}</p>
      {a.chart && a.chart.length > 0 && <Bars data={a.chart} />}
      {cols.length > 0 && (
        <table className="text-xs w-full">
          <thead><tr>{cols.map((c) => <th key={c} className="text-left font-medium text-slate-500 border-b py-1 pr-3">{c}</th>)}</tr></thead>
          <tbody>{a.table.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="py-1 pr-3 border-b border-slate-100">{String(r[c])}</td>)}</tr>)}</tbody>
        </table>
      )}
      <details className="text-xs">
        <summary className="cursor-pointer text-slate-500">호출한 API 보기 ({a.calls.length})</summary>
        {a.calls.map((c, i) => (
          <div key={i} className="mt-2">
            <p className="font-mono text-[11px] break-all"><b>{c.method}</b> {c.url} → {c.status}</p>
            <pre className="bg-slate-900 text-slate-100 rounded p-2 mt-1 max-h-48 overflow-auto text-[10px]">{JSON.stringify(c.body, null, 2)}</pre>
          </div>
        ))}
      </details>
    </div>
  );
}

export function Chat({ factories }: { factories: Factory[] }) {
  const [factoryId, setFactoryId] = useState(factories[0]?.id ?? "");
  const lines = factories.find((f) => f.id === factoryId)?.lines ?? [];
  const [lineId, setLineId] = useState(lines[lines.length - 1]?.id ?? "");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const lineName = lines.find((l) => l.id === lineId)?.name ?? "";

  async function ask(presetId: PresetId, label: string) {
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", text: label.replace("{라인}", lineName) }]);
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ presetId, factoryId, lineId }) });
      const body = await res.json();
      setMsgs((m) => [...m, res.ok ? { role: "bot", a: body } : { role: "err", text: body.error ?? "오류" }]);
    } finally { setBusy(false); }
  }

  return (
    <div className="flex-1 flex flex-col pb-4">
      <div className="flex-1 space-y-4 pb-4">
        {msgs.length === 0 && (
          <div className="bg-white rounded-xl p-6 text-sm text-slate-600">
            <p className="font-medium text-slate-900 mb-1">비전검사 데이터에 대해 물어보세요.</p>
            <p>아래 질문 버튼을 누르면 AMPLAB 허브의 판틀용 API를 실제로 호출해 답합니다. 자연어 입력은 LLM 연결 후 활성화됩니다.</p>
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? <div key={i} className="ml-auto max-w-[75%] bg-sky-700 text-white rounded-2xl rounded-br-sm px-4 py-2 text-sm w-fit">{m.text}</div>
          : m.role === "bot" ? <div key={i} className="max-w-[90%] bg-white rounded-2xl rounded-bl-sm px-4 py-3 text-sm"><AnswerView a={m.a} /></div>
          : <div key={i} className="bg-red-50 text-red-800 rounded p-3 text-sm">{m.text}</div>)}
        {busy && <div className="text-xs text-slate-500">허브 API 조회 중…</div>}
      </div>
      <div className="sticky bottom-0 bg-[#eef1f4] pt-2 space-y-2">
        <div className="flex gap-2 text-sm">
          <select value={factoryId} onChange={(e) => setFactoryId(e.target.value)} className="border rounded px-2 py-1 bg-white">
            {factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select value={lineId} onChange={(e) => setLineId(e.target.value)} className="border rounded px-2 py-1 bg-white">
            {lines.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.id} disabled={busy || !factoryId} onClick={() => ask(p.id, p.label)}
              className="text-sm bg-white border border-sky-200 hover:border-sky-500 rounded-full px-3 py-1.5 disabled:opacity-50">
              {p.label.replace("{라인}", lineName)}
            </button>
          ))}
        </div>
        <input disabled placeholder="자유 질문 입력 — LLM 연결 시 활성화" className="w-full border rounded-lg px-3 py-2 bg-slate-100 text-sm" />
      </div>
    </div>
  );
}
