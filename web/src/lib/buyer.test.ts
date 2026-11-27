import { afterEach, expect, test, vi } from "vitest";
import {
  BUYER_MAX_LENGTH,
  loadBuyer,
  loadConsumerName,
  loadRegion,
  saveBuyer,
  saveConsumerName,
  saveRegion,
  validateBuyer,
  validateConsumerName,
} from "./buyer";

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

test("以前に出品用として覚えた屋号（fishtech:seller）を引き継ぐ。新しい値があればそちらを使う", () => {
  localStorage.setItem("fishtech:seller", "旧屋号");
  expect(loadBuyer()).toBe("旧屋号");
  saveBuyer("山田鮮魚");
  expect(loadBuyer()).toBe("山田鮮魚");
});

test("保存できたら true、できなければ false を返す（設定画面が伝えるため）", () => {
  expect(saveBuyer("山田鮮魚")).toBe(true);
  expect(saveConsumerName("はなこ")).toBe(true);
  expect(saveRegion("九州")).toBe(true);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(saveBuyer("山田鮮魚")).toBe(false);
  expect(saveConsumerName("はなこ")).toBe(false);
  expect(saveRegion("九州")).toBe(false);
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

test("届け先の地域を保存して読める。無い・不正なら既定（関東）", () => {
  expect(loadRegion()).toBe("関東");
  saveRegion("九州");
  expect(loadRegion()).toBe("九州");
  localStorage.setItem("fishtech:region", "火星");
  expect(loadRegion()).toBe("関東");
});

test("localStorage が使えなくても、届け先は既定で動く", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadRegion()).toBe("関東");
  expect(() => saveRegion("九州")).not.toThrow();
});

test("消費者の名前：前後の空白を取る。空と上限超えはエラー、ちょうどなら通る", () => {
  expect(validateConsumerName("  はなこ  ")).toEqual({
    ok: true,
    buyer: "はなこ",
  });
  expect(validateConsumerName("   ")).toMatchObject({ ok: false });
  expect(validateConsumerName("あ".repeat(BUYER_MAX_LENGTH))).toMatchObject({
    ok: true,
  });
  expect(validateConsumerName("あ".repeat(BUYER_MAX_LENGTH + 1))).toMatchObject(
    {
      ok: false,
    },
  );
});

test("消費者の名前は、業者の屋号とは別に端末に覚える", () => {
  expect(loadConsumerName()).toBe("");
  saveConsumerName("はなこ");
  expect(loadConsumerName()).toBe("はなこ");
  expect(loadBuyer()).toBe(""); // 屋号は混ざらない
  saveBuyer("山田鮮魚");
  expect(loadConsumerName()).toBe("はなこ");
});

test("localStorage が使えなくても、消費者の名前の読み書きは落ちない", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadConsumerName()).toBe("");
  expect(() => saveConsumerName("はなこ")).not.toThrow();
});
