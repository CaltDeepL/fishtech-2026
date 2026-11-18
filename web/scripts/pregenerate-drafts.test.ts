// @vitest-environment node
// jsdom では import.meta.url が file: にならず、スクリプト側の URL 解決が失敗する
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { draftKey } from "../src/lib/draftKey.ts";
import { presetInputs } from "./pregenerate-drafts.ts";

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
