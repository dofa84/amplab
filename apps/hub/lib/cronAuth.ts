import { timingSafeEqual } from "node:crypto";

/** null when the request carries `Authorization: Bearer $CRON_SECRET`, else a 401 response. */
export function checkCronSecret(req: Request): Response | null {
  const secret = process.env.CRON_SECRET ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const ok = secret.length >= 6 && got.length === secret.length && timingSafeEqual(Buffer.from(got), Buffer.from(secret));
  return ok ? null : Response.json({ error: "unauthorized" }, { status: 401 });
}
