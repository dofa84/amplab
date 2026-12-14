export type HubResponse = { status: number; body: unknown; url: string };
export interface HubClient { get(path: string, params?: Record<string, string | undefined>): Promise<HubResponse> }

/** Calls the AMPLAB hub REST v1. The API key goes only in the Authorization header and is never returned. */
export function createHubClient(baseUrl: string, apiKey: string, fetcher: typeof fetch = fetch): HubClient {
  return {
    async get(path, params = {}) {
      const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
      const url = `${baseUrl.replace(/\/$/, "")}${path}${qs ? `?${qs}` : ""}`;
      const res = await fetcher(url, { headers: { authorization: `Bearer ${apiKey}` }, cache: "no-store" });
      const body = await res.json().catch(() => ({ error: "invalid_json" }));
      return { status: res.status, body, url };
    },
  };
}
