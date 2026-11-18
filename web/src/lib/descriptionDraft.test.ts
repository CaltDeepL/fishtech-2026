import { afterEach, expect, test, vi } from "vitest";
import { draftKey } from "./draftKey";
import { requestDraft } from "./descriptionDraft";

afterEach(() => vi.restoreAllMocks());

const input = { species: "ノドグロ", method: "神経締め", origin: "石川県" };

function jsonResponse(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

test("キーは全角・半角と前後の空白の違いを吸収する", () => {
  expect(draftKey(" ノドグロ ", "神経締め", "石川県")).toBe(
    "ノドグロ|神経締め|石川県",
  );
  expect(draftKey("ＡＢＣ", "活け締め", "石川県")).toBe("ABC|活け締め|石川県");
});

test("同梱の下書きに当たれば、API を呼ばずに返す", async () => {
  const fetchFn = vi.fn();
  const presets = { [draftKey("ノドグロ", "神経締め", "石川県")]: "事前の文" };
  const result = await requestDraft(input, { fetchFn, presets });
  expect(result).toEqual({ text: "事前の文", source: "preset" });
  expect(fetchFn).not.toHaveBeenCalled();
});

test("外れたら /api/draft に魚種・締め方・産地だけを POST する", async () => {
  const fetchFn = vi
    .fn()
    .mockResolvedValue(jsonResponse({ text: "生成の文", source: "gemini" }));
  const result = await requestDraft(input, { fetchFn, presets: {} });
  expect(result).toEqual({ text: "生成の文", source: "gemini" });
  expect(fetchFn).toHaveBeenCalledTimes(1);
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe("/api/draft");
  expect(init.method).toBe("POST");
  expect(JSON.parse(init.body)).toEqual(input);
});

test("サーバーが定型文を返したときも、そのまま返す", async () => {
  const fetchFn = vi
    .fn()
    .mockResolvedValue(jsonResponse({ text: "定型", source: "template" }));
  expect(await requestDraft(input, { fetchFn, presets: {} })).toEqual({
    text: "定型",
    source: "template",
  });
});

test.each([
  ["HTTP エラー", () => Promise.resolve(jsonResponse({}, false))],
  ["通信失敗", () => Promise.reject(new Error("network"))],
  ["形の違う応答", () => Promise.resolve(jsonResponse({ nope: 1 }))],
  ["空の本文", () => Promise.resolve(jsonResponse({ text: "", source: "gemini" }))],
])("%s のときは error を返す（例外を投げない）", async (_name, impl) => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await requestDraft(input, {
    fetchFn: vi.fn().mockImplementation(impl),
    presets: {},
  });
  expect("error" in result && result.error).toBeTruthy();
});
