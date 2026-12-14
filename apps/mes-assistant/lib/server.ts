import { createHubClient } from "./hubClient";

export function hub() {
  const base = process.env.HUB_BASE_URL, key = process.env.HUB_API_KEY;
  if (!base || !key) throw new Error("HUB_BASE_URL / HUB_API_KEY not configured");
  return createHubClient(base, key);
}
