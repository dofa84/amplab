import { test, expect, beforeEach } from "vitest";
import { pool, withClaims } from "@/lib/db";
import {
  listSources, addSource, toggleSource, deleteSource, ensureDefaultSources,
  listKeywords, addKeyword, toggleKeyword, deleteKeyword, searchUrl, nextRuns, SCHEDULE_LABEL,
} from "@/lib/search";
import { resetData, makeTenant } from "./helpers";

beforeEach(resetData);
const op = <T,>(fn: Parameters<typeof withClaims<T>>[1]) => withClaims<T>({ app_role: "operator", email: "a@b.c" }, fn);

test("Google is the default source and cannot be deleted", async () => {
  await makeTenant("판틀(운영)", "operator");
  await op((c) => ensureDefaultSources(c));
  await op((c) => ensureDefaultSources(c)); // idempotent
  const s = await op((c) => listSources(c));
  expect(s.map((x) => x.name)).toEqual(["Google"]);
  expect(s[0].is_default).toBe(true);
  await expect(op((c) => deleteSource(c, s[0].id, "a"))).rejects.toThrow();
});

test("a plain site URL becomes a Google site: search; a {q} template is kept", async () => {
  await makeTenant("판틀(운영)", "operator");
  await op((c) => addSource(c, "a", { name: "식품저널", url: "https://www.foodnews.co.kr/news" }));
  await op((c) => addSource(c, "a", { name: "네이버", url: "https://search.naver.com/search.naver?query={q}" }));
  const s = await op((c) => listSources(c));
  const fj = s.find((x) => x.name === "식품저널")!;
  expect(fj.kind).toBe("site");
  expect(searchUrl(fj.url_template, "이물 검출")).toBe("https://www.google.com/search?q=site%3Awww.foodnews.co.kr%20%EC%9D%B4%EB%AC%BC%20%EA%B2%80%EC%B6%9C");
  const nv = s.find((x) => x.name === "네이버")!;
  expect(nv.kind).toBe("template");
  expect(searchUrl(nv.url_template, "X-ray")).toBe("https://search.naver.com/search.naver?query=X-ray");
});

test("source validation: needs a name and an http(s) URL", async () => {
  await makeTenant("판틀(운영)", "operator");
  await expect(op((c) => addSource(c, "a", { name: "", url: "https://a.com" }))).rejects.toThrow();
  await expect(op((c) => addSource(c, "a", { name: "x", url: "javascript:alert(1)" }))).rejects.toThrow();
  await expect(op((c) => addSource(c, "a", { name: "x", url: "not a url" }))).rejects.toThrow();
});

test("sources toggle and delete", async () => {
  await makeTenant("판틀(운영)", "operator");
  await op((c) => addSource(c, "a", { name: "식품저널", url: "foodnews.co.kr" }));
  const [s] = await op((c) => listSources(c));
  await op((c) => toggleSource(c, s.id, "a"));
  expect((await op((c) => listSources(c)))[0].active).toBe(false);
  await op((c) => deleteSource(c, s.id, "a"));
  expect(await op((c) => listSources(c))).toHaveLength(0);
});

test("keywords: trimmed, duplicates ignored, toggle and delete", async () => {
  await makeTenant("판틀(운영)", "operator");
  await op((c) => addKeyword(c, "a", "  식품 비전검사 "));
  await op((c) => addKeyword(c, "a", "식품 비전검사"));
  await expect(op((c) => addKeyword(c, "a", "   "))).rejects.toThrow();
  const k = await op((c) => listKeywords(c));
  expect(k.map((x) => x.keyword)).toEqual(["식품 비전검사"]);
  await op((c) => toggleKeyword(c, k[0].id, "a"));
  expect((await op((c) => listKeywords(c)))[0].active).toBe(false);
  await op((c) => deleteKeyword(c, k[0].id, "a"));
  expect(await op((c) => listKeywords(c))).toHaveLength(0);
  expect((await pool.query("select count(*)::int n from audit_logs")).rows[0].n).toBe(3); // add, toggle, delete — the duplicate add writes nothing
});

test("schedule: twice a week, Mon and Thu 09:00 KST", () => {
  expect(SCHEDULE_LABEL).toBe("매주 월·목 09:00 (KST)");
  // 2026-12-14 is a Monday. 10:00 KST = 01:00Z, so Monday's run already passed.
  const r = nextRuns(new Date("2026-12-14T01:00:00Z"), 3);
  expect(r.map((d) => d.toISOString())).toEqual(["2026-12-17T00:00:00.000Z", "2026-12-21T00:00:00.000Z", "2026-12-24T00:00:00.000Z"]);
  expect(nextRuns(new Date("2026-12-13T23:59:00Z"), 1)[0].toISOString()).toBe("2026-12-14T00:00:00.000Z");
});
