import Link from "next/link";

type Tone = "stone" | "green" | "amber" | "red" | "blue" | "violet";
const SQUARE: Record<Tone, string> = {
  stone: "bg-rule", green: "bg-pg", amber: "bg-caution", red: "bg-bad", blue: "bg-sub", violet: "bg-ink",
};

/** Square marker + label, the brand's square-block motif. */
export function Badge({ children, tone = "stone" }: { children: React.ReactNode; tone?: Tone }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-field px-1.5 py-0.5 text-[11px] font-medium text-ink whitespace-nowrap">
      <i className={`inline-block size-2 ${SQUARE[tone]}`} />{children}
    </span>
  );
}

export const STATUS_TONE = { review: "stone", contacting: "blue", promising: "amber", partner: "green", dropped: "red" } as const;

export function PageHeader({ no, title, mark, sub, action }: { no?: string; title: string; mark?: string; sub?: string; action?: React.ReactNode }) {
  return (
    <header className="border-t-4 border-ink pt-5 mb-8 flex items-start justify-between gap-6">
      <div className="flex items-start gap-3">
        {no && <span className="text-sm font-bold mt-1">{no}</span>}
        <div>
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">
            {mark ? <><span className="mark">{mark}</span> {title}</> : title}
          </h1>
          {sub && <p className="text-sm text-sub mt-2">{sub}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-rule pb-2 mb-4">
      <h2 className="flex items-center gap-2 text-[15px] font-bold"><i className="inline-block size-2.5 bg-ink" />{children}</h2>
      {aside}
    </div>
  );
}

export function Card({ title, children, className = "", aside }: { title?: string; children: React.ReactNode; className?: string; aside?: React.ReactNode }) {
  return (
    <section className={`bg-surface rounded-md p-6 ${className}`}>
      {title && <SectionTitle aside={aside}>{title}</SectionTitle>}
      {children}
    </section>
  );
}

export function Stat({ label, value, note, accent }: { label: string; value: React.ReactNode; note?: string; accent?: boolean }) {
  return (
    <div className="bg-surface rounded-md px-5 py-4">
      <p className="text-xs text-sub">{label}</p>
      <p className={`mt-1 text-2xl font-bold tracking-tight ${accent ? "text-pg-deep" : ""}`}>{value}</p>
      {note && <p className="text-[11px] text-mute mt-0.5">{note}</p>}
    </div>
  );
}

export const btnCls = "inline-flex items-center justify-center gap-1.5 h-9 rounded-sm bg-ink px-4 text-sm font-semibold text-paper hover:bg-black transition-colors";
export const ghostBtnCls = "inline-flex items-center justify-center gap-1.5 h-8 rounded-sm border border-rule px-3 text-[13px] text-sub hover:border-ink hover:text-ink transition-colors";
export const inputCls = "mt-1 w-full h-9 rounded-sm border border-line bg-field px-2.5 text-sm placeholder:text-mute focus:border-ink focus:outline-none";
export const areaCls = "mt-1 w-full rounded-sm border border-line bg-field px-2.5 py-2 text-sm focus:border-ink focus:outline-none";

export function ButtonLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className={btnCls}>{children}</Link>;
}

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "-";
  return new Date(d).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
}

/** Thin table with the brand's horizontal rules. */
export const tableCls = "w-full text-sm border-t-2 border-ink";
export const thCls = "px-3 py-2.5 text-left text-xs font-medium text-mute border-b border-rule whitespace-nowrap";
export const tdCls = "px-3 py-3 align-top";
export const trCls = "border-b border-line hover:bg-surface transition-colors";
