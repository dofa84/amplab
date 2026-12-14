import Link from "next/link";

export function Badge({ children, tone = "stone" }: { children: React.ReactNode; tone?: "stone" | "green" | "amber" | "red" | "blue" | "violet" }) {
  const t = {
    stone: "bg-stone-100 text-stone-700", green: "bg-emerald-100 text-emerald-800", amber: "bg-amber-100 text-amber-900",
    red: "bg-red-100 text-red-800", blue: "bg-sky-100 text-sky-800", violet: "bg-violet-100 text-violet-800",
  }[tone];
  return <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${t}`}>{children}</span>;
}

export const STATUS_TONE = { review: "stone", contacting: "blue", promising: "violet", partner: "green", dropped: "red" } as const;

export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between mb-5">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {sub && <p className="text-sm text-stone-500 mt-1">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bg-white border border-stone-200 rounded-lg p-4 ${className}`}>
      {title && <h2 className="text-sm font-semibold mb-3">{title}</h2>}
      {children}
    </section>
  );
}

export function ButtonLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="rounded bg-stone-900 text-white text-sm px-3 py-1.5">{children}</Link>;
}

export const inputCls = "mt-1 w-full border border-stone-300 rounded px-2 py-1.5 text-sm bg-white";
export const btnCls = "rounded bg-stone-900 text-white text-sm px-3 py-1.5";

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "-";
  return new Date(d).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
}
