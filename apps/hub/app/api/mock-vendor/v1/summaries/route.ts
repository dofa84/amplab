import { timingSafeEqual } from "node:crypto";
import { withClaims } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { generateRange } from "@/lib/simulator";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Fake vendor endpoint. Only answers when the caller presents the credentials stored for the connection. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const conn = u.searchParams.get("connection") ?? "";
  const from = new Date(u.searchParams.get("from") ?? "");
  const to = new Date(u.searchParams.get("to") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(conn) || isNaN(+from) || isNaN(+to) || to <= from || +to - +from > 31 * 86400_000) {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const cred = await withClaims({ app_role: "service" }, (c) =>
    c.query("select api_key_enc, secret_enc from connection_credentials where connection_id=$1", [conn]));
  const row = cred.rows[0];
  const key = req.headers.get("x-api-key") ?? "";
  const secret = req.headers.get("x-api-secret") ?? "";
  if (!row || !same(key, decryptSecret(row.api_key_enc)) || !same(secret, decryptSecret(row.secret_enc))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return Response.json({ vendor: "Demo Vision", simulated: true, data: generateRange(conn, from, to) });
}
