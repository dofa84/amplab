"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, no, label }: { href: string; no: string; label: string }) {
  const active = usePathname().startsWith(href);
  return (
    <Link href={href} className={`group flex items-center gap-3 border-b border-line py-3.5 text-[15px] ${active ? "font-bold text-ink" : "text-sub hover:text-ink"}`}>
      <span className="text-[11px] font-bold w-4">{no}</span>
      <span className="flex-1">{label}</span>
      <i className={`inline-block size-2.5 ${active ? "bg-pg" : "bg-rule group-hover:bg-ink"}`} />
    </Link>
  );
}
