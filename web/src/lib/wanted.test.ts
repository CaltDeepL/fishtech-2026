import { expect, test } from "vitest";
import type { WantedFish } from "./auction";
import { deliveryNote } from "./wanted";

// 終了（09:15）の 1 分後（窓の中）と、31 分後（窓が閉じたあと）
const END = new Date("2026-11-27T09:15:00+09:00").getTime();
const OPEN = new Date(END + 60_000);
const CLOSED = new Date(END + 31 * 60_000);

const fish = (o: Partial<WantedFish>): WantedFish => ({
  id: "11111111-1111-4111-8111-111111111111",
  seller: "輪島港 山田水産",
  species: "ノドグロ",
  method: "神経締め",
  origin: "石川県輪島",
  landed_at: "2026-11-27T05:30:00+09:00",
  description: null,
  portions: 1,
  lot_portions: [{ id: "p1", no: 1, sold_at: null }],
  photo_url: null,
  buyer: null,
  buyer_region: null,
  sold_at: null,
  starts_at: "2026-11-27T09:00:00+09:00",
  duration_sec: 900,
  ...o,
});

test("売れていないときは、まだ売れていないと言う（屋号・地域は出さない）", () => {
  expect(deliveryNote(fish({}), OPEN)).toEqual({
    sold: false,
    text: "まだ売れていません",
  });
});

test("売れたら「地域の屋号に届きます」", () => {
  expect(
    deliveryNote(
      fish({
        buyer: "銀座の寿司店",
        buyer_region: "関東",
        sold_at: "2026-11-27T09:00:00+09:00",
      }), OPEN),
  ).toEqual({ sold: true, text: "関東の銀座の寿司店に届きます" });
});

test("売れたが地域が無い（0009 より前の購入）ときは、屋号だけで「屋号に届きます」", () => {
  expect(
    deliveryNote(
      fish({ buyer: "銀座の寿司店", sold_at: "2026-11-27T09:00:00+09:00" }), OPEN).text,
  ).toBe("銀座の寿司店に届きます");
});

test("sold_at が無ければ、buyer が入っていても売れた扱いにしない", () => {
  expect(deliveryNote(fish({ buyer: "銀座の寿司店" }), OPEN).sold).toBe(false);
});

const rows = (...sold: boolean[]) =>
  sold.map((x, i) => ({
    id: `p${i + 1}`,
    no: i + 1,
    sold_at: x ? "2026-11-27T09:20:00+09:00" : null,
  }));

test("消費者が小分けを全部買った魚は、「売れました」。名前も地域も出さない（#66。lots.sold_at は空のまま）", () => {
  const note = deliveryNote(
    fish({ portions: 4, lot_portions: rows(true, true, true, true) }), OPEN);
  expect(note).toEqual({
    sold: true,
    text: "売れました（個人の方に届きます）",
  });
});

test("分ける数 1 の魚を消費者が買ったときも、同じ「売れました」（判定の道は 1 つ）", () => {
  expect(
    deliveryNote(fish({ portions: 1, lot_portions: rows(true) }), OPEN),
  ).toEqual({ sold: true, text: "売れました（個人の方に届きます）" });
});

test("小分けが一部だけ売れているあいだは、売れた扱いにせず、残りを出す（#66）", () => {
  expect(
    deliveryNote(fish({ portions: 4, lot_portions: rows(true, true, false, false) }), OPEN),
  ).toEqual({ sold: false, text: "一部売れました（残り 2 / 4）" });
  expect(
    deliveryNote(fish({ portions: 4, lot_portions: rows(true, true, true, false) }), OPEN),
  ).toEqual({ sold: false, text: "一部売れました（残り 1 / 4）" });
});

test("小分けが 1 つも売れていなければ、まだ売れていません（分ける数 4 でも）", () => {
  expect(
    deliveryNote(fish({ portions: 4, lot_portions: rows(false, false, false, false) }), OPEN),
  ).toEqual({ sold: false, text: "まだ売れていません" });
});

test("小分けの行が無い魚は、売れた扱いにしない（全部売れたことにならない）", () => {
  expect(deliveryNote(fish({ portions: 4, lot_portions: [] }), OPEN).sold).toBe(false);
});

test("業者が丸ごと買った魚は、小分けが残っていても「屋号に届きます」（業者の購入が先）", () => {
  expect(
    deliveryNote(
      fish({
        buyer: "銀座の寿司店",
        buyer_region: "関東",
        sold_at: "2026-11-27T09:00:00+09:00",
        portions: 4,
        lot_portions: rows(false, false, false, false),
      }), OPEN),
  ).toEqual({ sold: true, text: "関東の銀座の寿司店に届きます" });
});

test("窓が閉じたあとは、「残り」を言わず、売れた数だけ出す（まだ買えるように読めない。#66）", () => {
  expect(
    deliveryNote(
      fish({ portions: 4, lot_portions: rows(true, true, false, false) }),
      CLOSED,
    ),
  ).toEqual({ sold: false, text: "一部売れました（2 / 4）" });
});

test("窓が閉じたあとでも、全部売れていれば「売れました」、1 つも売れていなければ「まだ売れていません」", () => {
  expect(
    deliveryNote(
      fish({ portions: 2, lot_portions: rows(true, true) }),
      CLOSED,
    ).sold,
  ).toBe(true);
  expect(
    deliveryNote(fish({ portions: 2, lot_portions: rows(false, false) }), CLOSED),
  ).toEqual({ sold: false, text: "まだ売れていません" });
});
