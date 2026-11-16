import { afterEach, expect, test, vi } from "vitest";
import { BUYER_MAX_LENGTH, loadBuyer, saveBuyer, validateBuyer } from "./buyer";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test("前後の空白を取って返す", () => {
  expect(validateBuyer("  山田鮮魚  ")).toEqual({
    ok: true,
    buyer: "山田鮮魚",
  });
});

test("空・空白だけはエラー", () => {
  expect(validateBuyer("")).toMatchObject({ ok: false });
  expect(validateBuyer("   ")).toMatchObject({ ok: false });
});

test("上限を超えるとエラー、ちょうどなら通る", () => {
  expect(validateBuyer("あ".repeat(BUYER_MAX_LENGTH))).toMatchObject({
    ok: true,
  });
  expect(validateBuyer("あ".repeat(BUYER_MAX_LENGTH + 1))).toMatchObject({
    ok: false,
  });
});

test("保存した屋号を読める。何も無ければ空文字", () => {
  expect(loadBuyer()).toBe("");
  saveBuyer("山田鮮魚");
  expect(loadBuyer()).toBe("山田鮮魚");
});

test("localStorage が例外を投げても、読み書きは落ちない", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadBuyer()).toBe("");
  expect(() => saveBuyer("山田鮮魚")).not.toThrow();
});
