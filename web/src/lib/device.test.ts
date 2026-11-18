import { afterEach, expect, test, vi } from "vitest";
import { getDeviceId, hasWanted, markWanted } from "./device";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test("端末 ID は UUID で、2 回目以降は同じ値を返す", () => {
  const id = getDeviceId();
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(getDeviceId()).toBe(id);
  expect(localStorage.getItem("fishtech:device")).toBe(id);
});

test("保存済みの UUID があればそれを使う。壊れた値は作り直す", () => {
  const saved = "22222222-2222-4222-8222-222222222222";
  localStorage.setItem("fishtech:device", saved);
  expect(getDeviceId()).toBe(saved);

  localStorage.setItem("fishtech:device", "broken");
  const fresh = getDeviceId();
  expect(fresh).not.toBe("broken");
  expect(fresh).toMatch(/^[0-9a-f-]{36}$/);
});

test("「食べたい」済みは lot ごとに覚える", () => {
  expect(hasWanted("a")).toBe(false);
  markWanted("a");
  expect(hasWanted("a")).toBe(true);
  expect(hasWanted("b")).toBe(false);
  markWanted("a"); // 重ねて呼んでも 1 件
  markWanted("b");
  expect(hasWanted("a")).toBe(true);
  expect(hasWanted("b")).toBe(true);
});

test("localStorage が使えなくても落ちず、端末 ID は同じ画面の間だけ保つ", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const id = getDeviceId();
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(getDeviceId()).toBe(id);
  expect(hasWanted("a")).toBe(false);
  expect(() => markWanted("a")).not.toThrow();
});
