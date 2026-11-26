import { afterEach, expect, test, vi } from "vitest";
import { requestAnswer } from "./ask";

afterEach(() => vi.restoreAllMocks());

const ID = "11111111-1111-4111-8111-111111111111";

test("質問を /api/ask に POST し、答えと出どころを返す", async () => {
  const fetchFn = vi.fn(async () =>
    Response.json({ text: "石川県輪島です。", source: "gemini" }),
  );
  const result = await requestAnswer(
    { audience: "consumer", question: "産地は？", lotId: ID },
    { fetchFn },
  );
  expect(result).toEqual({
    ok: true,
    text: "石川県輪島です。",
    source: "gemini",
  });
  const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("/api/ask");
  expect(init.method).toBe("POST");
  expect(JSON.parse(String(init.body))).toEqual({
    audience: "consumer",
    question: "産地は？",
    lotId: ID,
  });
});

test("lotId が無いときは、送らない", async () => {
  const fetchFn = vi.fn(async () =>
    Response.json({ text: "a", source: "groq" }),
  );
  await requestAnswer({ audience: "buyer", question: "q" }, { fetchFn });
  const init = (fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1];
  expect(JSON.parse(String(init.body))).toEqual({
    audience: "buyer",
    question: "q",
  });
});

test("定型の案内（template）もそのまま返す", async () => {
  const fetchFn = vi.fn(async () =>
    Response.json({ text: "いま答えられません", source: "template" }),
  );
  expect(
    await requestAnswer({ audience: "buyer", question: "q" }, { fetchFn }),
  ).toEqual({
    ok: true,
    text: "いま答えられません",
    source: "template",
  });
});

test.each([
  ["400", () => new Response("{}", { status: 400 })],
  ["502", () => new Response("{}", { status: 502 })],
  [
    "404（開発サーバーなど /api が無い）",
    () => new Response("<html>", { status: 404 }),
  ],
  ["形の違う応答", () => Response.json({ foo: 1 })],
  ["本文が空", () => Response.json({ text: " ", source: "gemini" })],
  ["知らない source", () => Response.json({ text: "a", source: "x" })],
  ["JSON でない応答", () => new Response("<html>", { status: 200 })],
])("%s は { ok: false, error } にする", async (_name, make) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await requestAnswer(
    { audience: "buyer", question: "q" },
    { fetchFn: vi.fn(async () => make()) },
  );
  expect(result.ok).toBe(false);
  expect("error" in result && result.error).toContain("もう一度");
});

test("通信が失敗（reject）したときも { ok: false } を返す", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await requestAnswer(
    { audience: "buyer", question: "q" },
    { fetchFn: vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) },
  );
  expect(result).toEqual({
    ok: false,
    error: expect.stringContaining("通信に失敗しました"),
  });
});

test("応答が来ないときは timeoutMs で打ち切り、待ち続けない", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const hang = vi.fn(
    (_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason),
        );
      }),
  );
  const result = await requestAnswer(
    { audience: "buyer", question: "q" },
    { fetchFn: hang as typeof fetch, timeoutMs: 20 },
  );
  expect(result).toEqual({
    ok: false,
    error: expect.stringContaining("時間がかかっています"),
  });
});

test("source: claude の答えも受け取る（主が Claude）", async () => {
  const fetchFn = vi.fn(async () =>
    Response.json({ text: "はい、マグロは現在競り中です。", source: "claude" }),
  );
  expect(
    await requestAnswer({ audience: "buyer", question: "q" }, { fetchFn }),
  ).toEqual({
    ok: true,
    text: "はい、マグロは現在競り中です。",
    source: "claude",
  });
});

test("Web 検索の出典（sources）は、http(s) の URL と題名の組だけを 3 件まで受け取る", async () => {
  const fetchFn = vi.fn(async () =>
    Response.json({
      text: "旬は秋です。",
      source: "claude",
      sources: [
        { url: "https://a.example.jp/", title: "A" },
        { url: "javascript:alert(1)", title: "悪い" },
        { url: "https://b.example.jp/", title: 1 },
        "https://c.example.jp/",
        { url: "http://d.example.jp/", title: "D" },
        { url: "https://e.example.jp/", title: "E" },
        { url: "https://f.example.jp/", title: "F" },
      ],
    }),
  );
  expect(
    await requestAnswer({ audience: "buyer", question: "q" }, { fetchFn }),
  ).toEqual({
    ok: true,
    text: "旬は秋です。",
    source: "claude",
    sources: [
      { url: "https://a.example.jp/", title: "A" },
      { url: "http://d.example.jp/", title: "D" },
      { url: "https://e.example.jp/", title: "E" },
    ],
  });
});

test("sources が配列でない・空なら、付けない", async () => {
  for (const sources of ["https://a.example.jp/", [], null]) {
    const fetchFn = vi.fn(async () =>
      Response.json({ text: "はい。", source: "claude", sources }),
    );
    expect(
      await requestAnswer({ audience: "buyer", question: "q" }, { fetchFn }),
    ).toEqual({
      ok: true,
      text: "はい。",
      source: "claude",
    });
  }
});
