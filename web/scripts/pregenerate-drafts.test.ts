// @vitest-environment node
// jsdom では import.meta.url が file: にならず、スクリプト側の URL 解決が失敗する
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { draftKey } from "../src/lib/draftKey.ts";
import { generateWithRetry, presetInputs } from "./pregenerate-drafts.ts";

test("事前生成の組み合わせは 30〜50 件で、重複しない", () => {
  const inputs = presetInputs();
  expect(inputs.length).toBeGreaterThanOrEqual(30);
  expect(inputs.length).toBeLessThanOrEqual(50);
  const keys = inputs.map((i) => draftKey(i.species, i.method, i.origin));
  expect(new Set(keys).size).toBe(keys.length);
});

test("産地は出品画面の初期値（石川県）で、締め方は選択肢のとおり", () => {
  for (const i of presetInputs()) expect(i.origin).toBe("石川県");
  expect(new Set(presetInputs().map((i) => i.method)).size).toBe(5);
});

// 生成して JSON を作ったあとに効く。まだ生成していない（空）あいだは通る
test("同梱の下書きは、事前生成の組み合わせのキーだけで、300 文字以内", () => {
  const keys = new Set(
    presetInputs().map((i) => draftKey(i.species, i.method, i.origin)),
  );
  const presets: Record<string, string> = JSON.parse(
    readFileSync(
      new URL("../src/data/description-drafts.json", import.meta.url),
      "utf8",
    ),
  );
  for (const [key, text] of Object.entries(presets)) {
    expect(keys.has(key)).toBe(true);
    expect(text.length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(300);
  }
});

const ok = { text: "文", source: "gemini" as const };
const ng = { text: "定型", source: "template" as const };

test("失敗したらやり直し、通ったらそこで止まる", async () => {
  const generate = vi.fn().mockResolvedValueOnce(ng).mockResolvedValueOnce(ok);
  const wait = vi.fn().mockResolvedValue(undefined);
  expect(await generateWithRetry(generate, { attempts: 3, waitMs: 1, wait })).toEqual(ok);
  expect(generate).toHaveBeenCalledTimes(2);
  expect(wait).toHaveBeenCalledTimes(1);
});

test("最初から通れば、やり直さず待たない", async () => {
  const generate = vi.fn().mockResolvedValue(ok);
  const wait = vi.fn();
  await generateWithRetry(generate, { attempts: 3, waitMs: 1, wait });
  expect(generate).toHaveBeenCalledTimes(1);
  expect(wait).not.toHaveBeenCalled();
});

test("回数の上限まで失敗したら、最後の結果（失敗）を返す", async () => {
  const generate = vi.fn().mockResolvedValue(ng);
  const wait = vi.fn().mockResolvedValue(undefined);
  expect(await generateWithRetry(generate, { attempts: 3, waitMs: 1, wait })).toEqual(ng);
  expect(generate).toHaveBeenCalledTimes(3);
});
