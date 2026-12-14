import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createHubClient } from "./hubClient";

const onWorkers = () => typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

/** Hub client. On Workers, calls go through the HUB service binding (same-account workers.dev fetches are blocked). */
export function hub() {
  const base = process.env.HUB_BASE_URL, key = process.env.HUB_API_KEY;
  if (!base || !key) throw new Error("HUB_BASE_URL / HUB_API_KEY not configured");
  const binding = onWorkers() ? (getCloudflareContext().env as { HUB?: { fetch: typeof fetch } }).HUB : undefined;
  return createHubClient(base, key, binding ? ((u, i) => binding.fetch(u, i)) as typeof fetch : fetch);
}
