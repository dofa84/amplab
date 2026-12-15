import { STAGES, STAGE_LABEL, type Stage } from "@/lib/customers";

/** Funnel progress as four squares (MQL→SAL→SQL→계약) + label; lost shows red. */
export function StageBadge({ stage }: { stage: Stage }) {
  const idx = STAGES.indexOf(stage);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="flex gap-0.5">
        {[0, 1, 2, 3].map((i) => (
          <i key={i} className={`inline-block size-2 ${stage === "lost" ? "bg-bad/40" : i <= idx ? (stage === "won" ? "bg-pg" : "bg-ink") : "bg-line"}`} />
        ))}
      </span>
      <span className={`text-xs font-bold ${stage === "lost" ? "text-bad" : stage === "won" ? "text-pg-deep" : ""}`}>{STAGE_LABEL[stage]}</span>
    </span>
  );
}
