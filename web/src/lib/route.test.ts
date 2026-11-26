import { expect, test } from "vitest";
import { lotUrl, parseLotId } from "./route";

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
