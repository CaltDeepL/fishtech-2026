import { expect, test } from "vitest";
import {
  BUSINESS_SETTINGS_PATH,
  CONSUMER_SETTINGS_PATH,
  lotUrl,
  parseLotId,
  parseScreen,
} from "./route";

const ID = "11111111-1111-4111-8111-111111111111";

test("?lot= が無ければ none（業者版を出す）", () => {
  expect(parseLotId("")).toEqual({ kind: "none" });
  expect(parseLotId("?foo=bar")).toEqual({ kind: "none" });
});

test("?lot=<uuid> なら、その id を返す（大文字は小文字にそろえる）", () => {
  expect(parseLotId(`?lot=${ID}`)).toEqual({ kind: "lot", id: ID });
  expect(parseLotId(`?lot=${ID.toUpperCase()}`)).toEqual({
    kind: "lot",
    id: ID,
  });
});

test("?lot= があっても uuid でなければ invalid（業者版には落とさない）", () => {
  expect(parseLotId("?lot=")).toEqual({ kind: "invalid" });
  expect(parseLotId("?lot=abc")).toEqual({ kind: "invalid" });
  expect(parseLotId(`?lot=${ID}x`)).toEqual({ kind: "invalid" });
});

test("lotUrl は /?lot=<id> を作り、parseLotId で同じ id に戻る", () => {
  const url = lotUrl("https://fishtech-2026-iota.vercel.app", ID);
  expect(url).toBe(`https://fishtech-2026-iota.vercel.app/?lot=${ID}`);
  expect(parseLotId(new URL(url).search)).toEqual({ kind: "lot", id: ID });
});

test("lotUrl は origin 末尾の / を二重にしない", () => {
  expect(lotUrl("http://localhost:5173/", ID)).toBe(
    `http://localhost:5173/?lot=${ID}`,
  );
});

test("parseScreen：?lot= が最優先、次に ?view=、どちらも無ければ入口", () => {
  expect(parseScreen("")).toEqual({ kind: "home" });
  expect(parseScreen("?view=unknown")).toEqual({ kind: "home" });
  expect(parseScreen("?view=business")).toEqual({ kind: "business" });
  expect(parseScreen("?view=consumer")).toEqual({ kind: "consumer" });
  expect(parseScreen(`?view=business&lot=${ID}`)).toEqual({
    kind: "lot",
    id: ID,
  });
  expect(parseScreen("?view=business&lot=abc")).toEqual({ kind: "invalid" });
});

test("parseScreen：設定画面（見た目だけ。#64）。?lot= があればそちらが優先", () => {
  expect(parseScreen("?view=consumer-settings")).toEqual({
    kind: "consumer-settings",
  });
  expect(parseScreen("?view=business-settings")).toEqual({
    kind: "business-settings",
  });
  expect(parseScreen(`?view=consumer-settings&lot=${ID}`)).toEqual({
    kind: "lot",
    id: ID,
  });
});

test("設定画面のパス定数は、parseScreen で同じ画面に戻る", () => {
  expect(parseScreen(new URL(CONSUMER_SETTINGS_PATH, "http://x").search)).toEqual(
    { kind: "consumer-settings" },
  );
  expect(parseScreen(new URL(BUSINESS_SETTINGS_PATH, "http://x").search)).toEqual(
    { kind: "business-settings" },
  );
});
