import { afterEach, expect, test, vi } from "vitest";
import { handleDraftRequest } from "./handler.ts";

afterEach(() => vi.restoreAllMocks());

const body = { species: "ノドグロ", method: "神経締め", origin: "石川県" };
const env = { GEMINI_API_KEY: "g-secret", GROQ_API_KEY: "q-secret" };

const post = (b: unknown) =>
  new Request("http://localhost/api/draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof b === "string" ? b : JSON.stringify(b),
  });

const geminiOk = () =>
  vi.fn(async () =>
    Response.json({ candidates: [{ content: { parts: [{ text: "下書きの文" }] } }] }),
  );

test("正しい入力には { text, source } を返す", async () => {
  const res = await handleDraftRequest(post(body), { fetchFn: geminiOk(), env });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ text: "下書きの文", source: "gemini" });
});

test("LLM_PROVIDER=groq なら groq を先に呼ぶ。未設定・不正な値は gemini", async () => {
  const fetchFn = vi.fn(async (url: string | URL | Request) =>
    String(url).includes("groq")
      ? Response.json({ choices: [{ message: { content: "groq の文" } }] })
      : Response.json({ candidates: [{ content: { parts: [{ text: "gemini の文" }] } }] }),
  );
  const run = async (llm?: string) => {
    const res = await handleDraftRequest(post(body), {
      fetchFn,
      env: { ...env, LLM_PROVIDER: llm },
    });
    return ((await res.json()) as { source: string }).source;
  };
  expect(await run("groq")).toBe("groq");
  expect(await run(undefined)).toBe("gemini");
  expect(await run("openai")).toBe("gemini");
});

test.each([
  ["JSON でない本文", "not json"],
  ["締め方が選択肢にない", { ...body, method: "なんか" }],
  ["魚種が空", { ...body, species: "" }],
])("%s は 400 で、LLM を呼ばない", async (_name, b) => {
  const fetchFn = vi.fn();
  const res = await handleDraftRequest(post(b), { fetchFn, env });
  expect(res.status).toBe(400);
  expect(fetchFn).not.toHaveBeenCalled();
});

test("大きすぎる本文は 413 で、LLM を呼ばない", async () => {
  const fetchFn = vi.fn();
  const res = await handleDraftRequest(post({ ...body, species: "あ".repeat(5000) }), { fetchFn, env });
  expect(res.status).toBe(413);
  expect(fetchFn).not.toHaveBeenCalled();
});

test("Content-Length が大きすぎるときは、本文を読まずに 413", async () => {
  const fetchFn = vi.fn();
  const req = new Request("http://localhost/api/draft", {
    method: "POST",
    headers: { "content-length": "99999" },
    body: JSON.stringify(body),
  });
  expect((await handleDraftRequest(req, { fetchFn, env })).status).toBe(413);
  expect(fetchFn).not.toHaveBeenCalled();
});

test("プロバイダが全部だめでも 200 で定型文を返し、キーを応答に含めない", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchFn = vi.fn(async () => new Response("secret g-secret", { status: 500 }));
  const res = await handleDraftRequest(post(body), { fetchFn, env });
  expect(res.status).toBe(200);
  const text = await res.text();
  expect(JSON.parse(text).source).toBe("template");
  expect(text).not.toContain("g-secret");
  expect(text).not.toContain("q-secret");
});
