export function normalizeDomain(url: string | null | undefined): string | null {
  const s = (url ?? "").trim().toLowerCase();
  if (!s) return null;
  const host = s.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/^www\./, "").replace(/:\d+$/, "");
  return host.includes(".") ? host : null;
}

export function normalizeName(name: string): string {
  return name.toLowerCase()
    .replace(/\(주\)|㈜|주식회사|\b(inc|corp|co|ltd|llc|gmbh|corporation|company)\b\.?/g, "")
    .replace(/[\s.,()'"\-_&]/g, "");
}
