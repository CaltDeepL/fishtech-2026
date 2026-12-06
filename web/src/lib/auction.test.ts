import { expect, test } from "vitest";
import {
  CONSUMER_WINDOW_SEC,
  consumerOffer,
  currentPrice,
  formatCountdown,
  groupLots,
  lotStatus,
  portionKg,
  portionPrice,
  reachedFloor,
  remainingPortions,
  secondsUntilEnd,
  secondsUntilOfferEnd,
  secondsUntilStart,
  type Lot,
  type PortionState,
} from "./auction";

const T0 = new Date("2026-11-15T03:00:00.000Z").getTime();
const at = (sec: number) => new Date(T0 + sec * 1000);

// 開始 5000 円 → 10 分（600 秒）で下限 3000 円 → 15 分（900 秒）で終了
function lot(
  overrides: Partial<Lot> & Partial<PortionState> = {},
): Lot & Partial<PortionState> {
  return {
    id: "a",
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: "2026-11-15T01:00:00.000Z",
    start_price: 5000,
    floor_price: 3000,
    starts_at: at(0).toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    portions: 1,
    lot_portions: [{ id: "p1", no: 1, sold_at: null }],
    buyer: null,
    buyer_region: null,
    buyer_kind: "business",
    sold_price: null,
    sold_at: null,
    created_at: at(-60).toISOString(),
    wants_count: 0,
    wants_by_reason: {},
    shipping_payer: "seller",
    photo_url: null,
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    brand: null,
    seller_face_url: null,
    ...overrides,
  };
}

test("開始前と開始の瞬間は開始価格", () => {
  expect(currentPrice(lot(), at(-10))).toBe(5000);
  expect(currentPrice(lot(), at(0))).toBe(5000);
});

test("途中は直線で下がる（300 秒で中間の 4000 円）", () => {
  expect(currentPrice(lot(), at(300))).toBe(4000);
});

test("整数円に四捨五入する", () => {
  const l = lot({
    start_price: 1000,
    floor_price: 500,
    decline_sec: 3,
    duration_sec: 3,
  });
  expect(currentPrice(l, at(1))).toBe(833); // 833.33…
});

// DB のトリガー（supabase/migrations/0018_buy_price.sql）と同じ入力・同じ答え。
// supabase/tests/18_buy_price.sql の「ちょうど 0.5」と揃える（片方を変えたら両方を直す）
test("ちょうど 0.5 円は切り上げる（DB の round と同じ）", () => {
  const l = lot({
    start_price: 1001,
    floor_price: 400,
    decline_sec: 2,
    duration_sec: 600,
  });
  expect(currentPrice(l, at(1))).toBe(701); // 700.5
});

test("decline_sec で下限に着き、以降は下限のまま止まる", () => {
  expect(currentPrice(lot(), at(600))).toBe(3000);
  expect(currentPrice(lot(), at(601))).toBe(3000);
  expect(currentPrice(lot(), at(899))).toBe(3000);
});

test("decline_sec が duration_sec と同じなら、終了の直前まで下限より高い", () => {
  const l = lot({ decline_sec: 900 });
  expect(currentPrice(l, at(899))).toBeGreaterThan(3000);
  expect(currentPrice(l, at(900))).toBe(3000);
});

test("開始価格と下限価格が同じなら、ずっとその値段", () => {
  const l = lot({ start_price: 3000, floor_price: 3000 });
  for (const s of [-5, 0, 100, 600, 899])
    expect(currentPrice(l, at(s))).toBe(3000);
});

test("どの時刻でも下限〜開始の範囲内で、時間とともに上がらない", () => {
  let prev = Infinity;
  for (let s = -5; s <= 1000; s += 7) {
    const p = currentPrice(lot(), at(s));
    expect(p).toBeGreaterThanOrEqual(3000);
    expect(p).toBeLessThanOrEqual(5000);
    expect(Number.isInteger(p)).toBe(true);
    expect(p).toBeLessThanOrEqual(prev);
    prev = p;
  }
});

test("下限に着いたかは decline_sec で決まる", () => {
  expect(reachedFloor(lot(), at(599))).toBe(false);
  expect(reachedFloor(lot(), at(600))).toBe(true);
  expect(reachedFloor(lot(), at(-1))).toBe(false);
});

test("状態：開始前は待機中、開始〜長さの手前は競り中、長さが過ぎたら終了", () => {
  expect(lotStatus(lot(), at(-1))).toBe("waiting");
  expect(lotStatus(lot(), at(0))).toBe("active");
  expect(lotStatus(lot(), at(899))).toBe("active");
  expect(lotStatus(lot(), at(900))).toBe("ended");
});

test("売れていれば、時刻に関係なく売約済み", () => {
  const sold = lot({
    buyer: "x",
    sold_price: 4500,
    sold_at: at(100).toISOString(),
  });
  expect(lotStatus(sold, at(50))).toBe("sold");
  expect(lotStatus(sold, at(2000))).toBe("sold");
});

test("残り秒数は切り上げ、0 を下回らない", () => {
  expect(secondsUntilStart(lot(), at(-61))).toBe(61);
  expect(secondsUntilStart(lot(), at(10))).toBe(0);
  expect(secondsUntilEnd(lot(), new Date(T0 + 899_500))).toBe(1);
  expect(secondsUntilEnd(lot(), at(1000))).toBe(0);
});

test.each([
  [0, "00:00"],
  [5, "00:05"],
  [125, "02:05"],
  [3599, "59:59"],
  [3725, "1:02:05"],
  [-3, "00:00"],
])("formatCountdown(%d) は %s", (sec, text) => {
  expect(formatCountdown(sec)).toBe(text);
});

test("groupLots はタブに分け、並べる。売約済みは終了に入る", () => {
  const lots = [
    lot({ id: "a", starts_at: at(-300).toISOString() }), // 競り中（終了は +600）
    lot({ id: "f", starts_at: at(-700).toISOString() }), // 競り中（終了は +200）
    lot({ id: "w2", starts_at: at(300).toISOString() }), // 待機中
    lot({ id: "w1", starts_at: at(60).toISOString() }), // 待機中
    lot({ id: "e", starts_at: at(-1000).toISOString() }), // 終了（終了は -100）
    lot({
      id: "s",
      starts_at: at(-100).toISOString(),
      buyer: "x",
      sold_price: 4800,
      sold_at: at(-50).toISOString(),
    }), // 売約済み（終了時刻は +800）
  ];
  const g = groupLots(lots, at(0));
  expect(g.active.map((l) => l.id)).toEqual(["f", "a"]);
  expect(g.waiting.map((l) => l.id)).toEqual(["w1", "w2"]);
  expect(g.ended.map((l) => l.id)).toEqual(["s", "e"]);
});

test("時間が進むと、競り中のロットが終了へ移る", () => {
  const lots = [lot({ id: "a" })];
  expect(groupLots(lots, at(899)).active).toHaveLength(1);
  expect(groupLots(lots, at(900)).ended).toHaveLength(1);
});

// 消費者が買える窓（#49）。lot() は 0 秒開始・900 秒で終了なので、終了は at(900)
const END = 900;
const WINDOW = CONSUMER_WINDOW_SEC;

test("窓は 30 分（DB の interval '30 minutes' と同じ）", () => {
  expect(CONSUMER_WINDOW_SEC).toBe(1800);
});

test("consumerOffer：待機中と競り中は before（終了の 1 ミリ秒前まで）", () => {
  expect(consumerOffer(lot(), at(-10))).toBe("before");
  expect(consumerOffer(lot(), at(0))).toBe("before");
  expect(consumerOffer(lot(), new Date(at(END).getTime() - 1))).toBe("before");
});

test("consumerOffer：終了ちょうどから窓の終わりの 1 ミリ秒前までが open", () => {
  expect(consumerOffer(lot(), at(END))).toBe("open");
  expect(consumerOffer(lot(), at(END + 1))).toBe("open");
  expect(
    consumerOffer(lot(), new Date(at(END + WINDOW).getTime() - 1)),
  ).toBe("open");
});

test("consumerOffer：窓の終わりちょうど以降は closed", () => {
  expect(consumerOffer(lot(), at(END + WINDOW))).toBe("closed");
  expect(consumerOffer(lot(), at(END + WINDOW + 1))).toBe("closed");
});

test("consumerOffer：売れていれば、いつでも sold（業者が買った分も）", () => {
  const sold = lot({ sold_at: at(100).toISOString() });
  expect(consumerOffer(sold, at(50))).toBe("sold");
  expect(consumerOffer(sold, at(END + 10))).toBe("sold");
  expect(consumerOffer(sold, at(END + WINDOW + 10))).toBe("sold");
});

test("secondsUntilOfferEnd：窓の終わりまでの秒数。切り上げ、0 未満にならない", () => {
  expect(secondsUntilOfferEnd(lot(), at(END))).toBe(WINDOW);
  expect(secondsUntilOfferEnd(lot(), at(END + WINDOW - 1))).toBe(1);
  expect(
    secondsUntilOfferEnd(lot(), new Date(at(END + WINDOW).getTime() - 1)),
  ).toBe(1);
  expect(secondsUntilOfferEnd(lot(), at(END + WINDOW))).toBe(0);
  expect(secondsUntilOfferEnd(lot(), at(END + WINDOW + 60))).toBe(0);
});

// 小分け（#66）。DB の policy は ceil(下限価格 ÷ 分ける数)（supabase/migrations/0015_lot_portions.sql）
test("portionPrice：下限価格 ÷ 分ける数、円未満は切り上げ（DB の policy と同じ）", () => {
  expect(portionPrice(400, 1)).toBe(400);
  expect(portionPrice(400, 2)).toBe(200);
  expect(portionPrice(400, 4)).toBe(100);
  expect(portionPrice(401, 4)).toBe(101); // 100.25 → 101
  expect(portionPrice(401, 2)).toBe(201); // 200.5 → 201
  expect(portionPrice(3, 4)).toBe(1); // 0.75 → 1（0 円にならない）
});

test("portionKg：量 ÷ 分ける数", () => {
  expect(portionKg(2, 4)).toBe(0.5);
  expect(portionKg(3, 1)).toBe(3);
});

const rows = (...sold: boolean[]) =>
  sold.map((s, i) => ({
    id: `p${i + 1}`,
    no: i + 1,
    sold_at: s ? at(END + 5).toISOString() : null,
  }));

test("remainingPortions：売れていない小分けの数", () => {
  expect(remainingPortions(rows(false, false, false, false))).toBe(4);
  expect(remainingPortions(rows(true, false, true, false))).toBe(2);
  expect(remainingPortions(rows(true, true))).toBe(0);
  expect(remainingPortions([])).toBe(0);
});

test("consumerOffer：小分けが 1 つでも残っていれば open のまま（売れた分が減っても）", () => {
  const partly = lot({ portions: 4, lot_portions: rows(true, true, true, false) });
  expect(consumerOffer(partly, at(END + 10))).toBe("open");
  expect(consumerOffer(partly, at(END + WINDOW))).toBe("closed");
});

test("consumerOffer：小分けが全部売れたら sold（窓の中でも外でも）", () => {
  const all = lot({ portions: 2, lot_portions: rows(true, true) });
  expect(consumerOffer(all, at(END + 10))).toBe("sold");
  expect(consumerOffer(all, at(END + WINDOW + 10))).toBe("sold");
});

test("consumerOffer：小分けの行が 1 つも無いロットは、窓の中でも買えない（closed）", () => {
  const none = lot({ portions: 2, lot_portions: [] });
  expect(consumerOffer(none, at(END + 10))).toBe("closed");
  expect(consumerOffer(none, at(10))).toBe("before");
});

test("consumerOffer：業者が買ったロットは、小分けが残っていても sold", () => {
  const bought = lot({
    sold_at: at(100).toISOString(),
    portions: 2,
    lot_portions: rows(false, false),
  });
  expect(consumerOffer(bought, at(END + 10))).toBe("sold");
});
