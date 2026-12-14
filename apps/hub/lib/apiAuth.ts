import { verifyApiKey, type Scope } from "./apiKeys";

/** Returns the caller's tenant, or a 401/403 Response to send back as-is. */
export async function requireApiKey(req: Request, scope: Scope): Promise<{ tenantId: string } | Response> {
  const h = req.headers.get("authorization") ?? "";
  const k = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  const u = new URL(req.url);
  const v = k ? await verifyApiKey(k, `${req.method} ${u.pathname}${u.search}`) : null;
  if (!v) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!v.scopes.includes(scope)) return Response.json({ error: "forbidden", required_scope: scope }, { status: 403 });
  return { tenantId: v.tenantId };
}

export const isUuid = (s: string | null): s is string => !!s && /^[0-9a-f-]{36}$/i.test(s);
