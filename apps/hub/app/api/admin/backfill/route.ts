import { checkCronSecret } from "@/lib/cronAuth";
import { withClaims } from "@/lib/db";
import { pullConnection } from "@/lib/pull";

export const dynamic = "force-dynamic";

/** Pull one day: [now - day days, +24h), hour-aligned. Call with day=30..1 to backfill a month. */
export async function POST(req: Request) {
  const denied = checkCronSecret(req);
  if (denied) return denied;
  const day = Number(new URL(req.url).searchParams.get("day"));
  if (!Number.isInteger(day) || day < 1 || day > 31) return Response.json({ error: "bad_request" }, { status: 400 });
  const end = Math.floor(Date.now() / 3600_000) * 3600_000;
  const from = new Date(end - day * 86400_000), to = new Date(from.getTime() + 86400_000);
  const conns = await withClaims({ app_role: "service" }, (c) => c.query("select id from connections where simulated"));
  const results = [];
  for (const { id } of conns.rows) results.push({ id, ...(await pullConnection(id, from, to, { retryDelayMs: 0 })) });
  return Response.json({ from, to, results });
}
