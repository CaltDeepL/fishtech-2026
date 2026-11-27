import { expect, test } from "vitest";
import type { Lot } from "./auction";
import { startOfTodayJst, summarizeToday } from "./summary";

// 日本時間 2026-11-26 15:00 = UTC 06:00
const NOW = new Date("2026-11-26T06:00:00.000Z");
const JST_MIDNIGHT = new Date("2026-11-25T15:00:00.000Z"); // 日本時間 11/26 0:00

function lot(overrides: Partial<Lot>): Lot {
  return {
    id: "x",
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2,
    method: "神経締め",
    origin: "石川県",
    landed_at: NOW.toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: NOW.toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    buyer: null,
    buyer_region: null,
    buyer_kind: "business",
    sold_price: null,
    sold_at: null,
    created_at: NOW.toISOString(),
    wants_count: 0,
    wants_by_reason: {},
    shipping_payer: "seller",
    portions: 1,
    lot_portions: [{ id: "p1", no: 1, sold_at: null }],
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    brand: null,
    seller_face_url: null,
    ...overrides,
  };
}

test("今日の始まりは日本時間の 0 時（端末のタイムゾーンに依存しない）", () => {
  expect(startOfTodayJst(NOW)).toEqual(JST_MIDNIGHT);
});

test("日本時間 0:00 ちょうどは今日、その 1 ミリ秒前は前日", () => {
  const justAfter = new Date(JST_MIDNIGHT.getTime());
  const justBefore = new Date(JST_MIDNIGHT.getTime() - 1);
  expect(startOfTodayJst(justAfter)).toEqual(JST_MIDNIGHT);
  expect(startOfTodayJst(justBefore).getTime()).toBe(
    JST_MIDNIGHT.getTime() - 24 * 3600 * 1000,
  );
});

test("ロットが無ければ、すべて 0", () => {
  expect(summarizeToday([], NOW)).toEqual({
    listed: 0,
    soldCount: 0,
    soldKg: 0,
    wants: 0,
  });
});

test("今日出品した分の出品数と「食べたい」を数える。前日に出した分は数えない", () => {
  const lots = [
    lot({ id: "a", wants_count: 3 }),
    lot({ id: "b", wants_count: 2 }),
    lot({
      id: "old",
      created_at: new Date(JST_MIDNIGHT.getTime() - 1).toISOString(),
      wants_count: 10,
    }),
  ];
  const s = summarizeToday(lots, NOW);
  expect(s.listed).toBe(2);
  expect(s.wants).toBe(5);
});

test("今日売れた分の件数と量を数える。前日に出して今日売れたものも入り、前日に売れたものは入らない", () => {
  const lots = [
    lot({
      id: "a",
      amount_kg: 2.5,
      sold_at: NOW.toISOString(),
      buyer: "A",
      sold_price: 4000,
    }),
    lot({
      id: "b",
      amount_kg: 1,
      created_at: new Date(JST_MIDNIGHT.getTime() - 3600_000).toISOString(),
      sold_at: NOW.toISOString(),
      buyer: "B",
      sold_price: 3500,
    }),
    lot({
      id: "c",
      amount_kg: 9,
      sold_at: new Date(JST_MIDNIGHT.getTime() - 1).toISOString(),
      buyer: "C",
      sold_price: 3000,
    }),
    lot({ id: "d", amount_kg: 4 }), // 売れていない
  ];
  const s = summarizeToday(lots, NOW);
  expect(s.soldCount).toBe(2);
  expect(s.soldKg).toBe(3.5);
  expect(s.listed).toBe(3); // a・c・d は今日の出品。b は前日の出品なので数えない
});

test("日本時間 0:00:00.000 ちょうどの出品・売れた分は今日に入る", () => {
  const edge = JST_MIDNIGHT.toISOString();
  const s = summarizeToday(
    [
      lot({
        created_at: edge,
        sold_at: edge,
        buyer: "A",
        sold_price: 4000,
        wants_count: 2,
      }),
    ],
    NOW,
  );
  expect(s).toEqual({ listed: 1, soldCount: 1, soldKg: 2, wants: 2 });
});

// ── 小分け（#66）：消費者が買った分は lot_portions にあり、lots.sold_at は空のまま ──
const soldAt = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();
const portionRows = (...soldMin: (number | null)[]) =>
  soldMin.map((m, i) => ({
    id: `p${i + 1}`,
    no: i + 1,
    sold_at: m === null ? null : soldAt(m),
  }));

test("小分けが全部、今日売れたロットは、売れた 1 件。量は小分けの合計（＝ロットの量）", () => {
  const s = summarizeToday(
    [
      lot({
        amount_kg: 2,
        portions: 4,
        lot_portions: portionRows(-30, -20, -10, -5),
      }),
    ],
    NOW,
  );
  expect(s.soldCount).toBe(1);
  expect(s.soldKg).toBe(2);
});

test("小分けが一部だけ売れたロットは、件数に数えず、量は売れた小分けの分だけ数える", () => {
  const s = summarizeToday(
    [
      lot({
        amount_kg: 2,
        portions: 4,
        lot_portions: portionRows(-30, -20, null, null),
      }),
    ],
    NOW,
  );
  expect(s.soldCount).toBe(0);
  expect(s.soldKg).toBe(1); // 2 kg ÷ 4 × 2 つ
});

test("小分けが全部売れた日が今日なら 1 件（最後の 1 つが売れた時刻で決める）。前日に一部、今日に残りが売れた場合も", () => {
  const yesterday = JST_MIDNIGHT.getTime() - 60_000 - NOW.getTime();
  const s = summarizeToday(
    [
      lot({
        amount_kg: 2,
        portions: 2,
        lot_portions: portionRows(yesterday / 60_000, -10),
      }),
    ],
    NOW,
  );
  expect(s.soldCount).toBe(1); // 最後が今日
  expect(s.soldKg).toBe(1); // 今日売れたのは 1 つぶん（前日の分は数えない）
});

test("前日に全部売れたロットは、件数にも量にも数えない", () => {
  const before = (JST_MIDNIGHT.getTime() - 60_000 - NOW.getTime()) / 60_000;
  const s = summarizeToday(
    [
      lot({
        portions: 2,
        lot_portions: portionRows(before, before - 5),
      }),
    ],
    NOW,
  );
  expect(s.soldCount).toBe(0);
  expect(s.soldKg).toBe(0);
});

test("業者が丸ごと買ったロットと、消費者に売れた小分けは、足し合わせる", () => {
  const s = summarizeToday(
    [
      lot({ id: "biz", amount_kg: 3, sold_at: soldAt(-60) }),
      lot({
        id: "con",
        amount_kg: 2,
        portions: 2,
        lot_portions: portionRows(-10, -5),
      }),
    ],
    NOW,
  );
  expect(s.soldCount).toBe(2);
  expect(s.soldKg).toBe(5);
});

test("小分けの行が無いロット（出品の 2 段目に失敗したもの）は、売れた数に入らない", () => {
  const s = summarizeToday([lot({ portions: 4, lot_portions: [] })], NOW);
  expect(s.soldCount).toBe(0);
  expect(s.soldKg).toBe(0);
});
