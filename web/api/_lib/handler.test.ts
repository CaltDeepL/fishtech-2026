// @vitest-environment node
// 公式 SDK は jsdom（ブラウザ相当）では動かない。api/ はサーバーで動くコードなので node で試す
import { afterEach, expect, test, vi } from "vitest";
import type { FishInfo, Lot } from "../../src/lib/auction.ts";
import { NO_LOTS_TEXT, UNAVAILABLE_TEXT } from "./ask.ts";
import { handleAskRequest, type LoadLots } from "./handler.ts";

afterEach(() => vi.restoreAllMocks());

const ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-11-15T03:05:00.000Z");
const env = { GEMINI_API_KEY: "g-secret", GROQ_API_KEY: "q-secret" };

const lot: Lot = {
  id: ID,
  seller: "山田水産",
  species: "ノドグロ",
  amount_kg: 2.5,
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: "2026-11-14T20:30:00.000Z",
  start_price: 5000,
  floor_price: 3000,
  starts_at: "2026-11-15T03:00:00.000Z",
  duration_sec: 600,
  decline_sec: 300,
  description: null,
  buyer: "銀座の寿司店",
  buyer_region: null,
  buyer_kind: "business",
  sold_price: null,
  sold_at: null,
  created_at: "2026-11-15T02:50:00.000Z",
  wants_count: 4,
  wants_by_reason: {},
  shipping_payer: "seller",
  portions: 1,
  lot_portions: [{ id: "p1", no: 1, sold_at: null }],
  photo_url: null,
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  brand: null,
  seller_face_url: null,
};
const fish: FishInfo = {
  id: ID,
  seller: lot.seller,
  species: lot.species,
  method: lot.method,
  origin: lot.origin,
  landed_at: lot.landed_at,
  description: null,
  photo_url: null,
};

const post = (b: unknown) =>
  new Request("http://localhost/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof b === "string" ? b : JSON.stringify(b),
  });

const body = { audience: "buyer", question: "ノドグロの産地は？" };
const loadLots: LoadLots = vi.fn(async (audience) => ({
  lots: audience === "buyer" ? [lot] : [fish],
}));
const geminiOk = (text = "石川県輪島です。") =>
  vi.fn(async () =>
    Response.json({ candidates: [{ content: { parts: [{ text }] } }] }),
  );
const deps = (fetchFn: typeof fetch, load: LoadLots = loadLots) => ({
  fetchFn,
  env,
  loadLots: load,
  now: () => NOW,
});

test("業者版：魚を取って LLM に渡し、{ text, source } を返す", async () => {
  const fetchFn = geminiOk();
  const res = await handleAskRequest(post(body), deps(fetchFn));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ text: "石川県輪島です。", source: "gemini" });
  expect(loadLots).toHaveBeenCalledWith("buyer");
  // LLM に送った材料に、出品者・今の値段が入り、購入者名は入らない
  const sent = String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body);
  expect(sent).toContain("山田水産");
  expect(sent).toContain("現在価格：3000 円");
  expect(sent).not.toContain("銀座の寿司店");
});

test("消費者版：魚の情報だけを取り、LLM に値段を送らない。lotId は「いま開いている魚」になる", async () => {
  const fetchFn = geminiOk();
  const res = await handleAskRequest(
    post({ audience: "consumer", question: "この魚の産地は？", lotId: ID }),
    deps(fetchFn),
  );
  expect(res.status).toBe(200);
  expect(loadLots).toHaveBeenCalledWith("consumer");
  const sent = String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body);
  expect(sent).toContain("いま開いている魚");
  expect(sent).not.toContain("5000");
  expect(sent).not.toContain("円");
});

test("主は既定で claude。LLM_PROVIDER で gemini・groq に替えられ、不正な値は claude", async () => {
  const fetchFn = vi.fn(async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes("anthropic")) {
      return Response.json({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text: "claude の答え" }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
    }
    return u.includes("groq")
      ? Response.json({ choices: [{ message: { content: "groq の答え" } }] })
      : Response.json({ candidates: [{ content: { parts: [{ text: "gemini の答え" }] } }] });
  });
  const run = async (llm?: string) => {
    const res = await handleAskRequest(post(body), {
      ...deps(fetchFn as unknown as typeof fetch),
      env: { ...env, ANTHROPIC_API_KEY: "c-secret", LLM_PROVIDER: llm },
    });
    return ((await res.json()) as { source: string }).source;
  };
  expect(await run(undefined)).toBe("claude");
  expect(await run("openai")).toBe("claude");
  expect(await run("gemini")).toBe("gemini");
  expect(await run("groq")).toBe("groq");
});

test.each([
  ["JSON でない本文", "not json"],
  ["audience が不正", { ...body, audience: "admin" }],
  ["質問が空", { ...body, question: "" }],
])("%s は 400 で、魚の取得も LLM も呼ばない", async (_name, b) => {
  const fetchFn = vi.fn();
  const load = vi.fn();
  const res = await handleAskRequest(post(b), deps(fetchFn as unknown as typeof fetch, load));
  expect(res.status).toBe(400);
  expect(fetchFn).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
});

test("大きすぎる本文は 413（申告の大きさでも、実際の大きさでも）", async () => {
  const fetchFn = vi.fn();
  const big = JSON.stringify({ ...body, question: "あ".repeat(2000) });
  const res = await handleAskRequest(post(big), deps(fetchFn as unknown as typeof fetch));
  expect(res.status).toBe(413);
  const lying = new Request("http://localhost/api/ask", {
    method: "POST",
    headers: { "content-length": "99999" },
    body: "{}",
  });
  expect((await handleAskRequest(lying, deps(fetchFn as unknown as typeof fetch))).status).toBe(413);
  expect(fetchFn).not.toHaveBeenCalled();
});

test("魚が 0 件なら、LLM を呼ばずにそのまま答える（無料枠を使わない）", async () => {
  const fetchFn = vi.fn();
  const res = await handleAskRequest(
    post(body),
    deps(fetchFn as unknown as typeof fetch, async () => ({ lots: [] })),
  );
  expect(await res.json()).toEqual({ text: NO_LOTS_TEXT, source: "template" });
  expect(fetchFn).not.toHaveBeenCalled();
});

test("魚を取れなかったら 502（詳細は返さない）で、LLM を呼ばない", async () => {
  const fetchFn = vi.fn();
  const res = await handleAskRequest(
    post(body),
    deps(fetchFn as unknown as typeof fetch, async () => ({ lots: [], error: "permission denied" })),
  );
  expect(res.status).toBe(502);
  expect(JSON.stringify(await res.json())).not.toContain("permission denied");
  expect(fetchFn).not.toHaveBeenCalled();
});

test("両方の LLM が失敗したら、200 で定型の案内を返し、キーは応答に出ない", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchFn = vi.fn(async () => new Response("quota", { status: 429 }));
  const res = await handleAskRequest(post(body), deps(fetchFn as unknown as typeof fetch));
  expect(res.status).toBe(200);
  const text = await res.text();
  expect(JSON.parse(text)).toEqual({ text: UNAVAILABLE_TEXT, source: "template" });
  expect(text).not.toContain("secret");
});
