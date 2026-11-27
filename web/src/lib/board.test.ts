import { describe, expect, it } from "vitest";
import { currentPrice, type Lot } from "./auction";
import { summarizeBoard } from "./board";

const T0 = new Date("2026-11-15T03:00:00.000Z").getTime();
const at = (sec: number) => new Date(T0 + sec * 1000);
const NOW = at(0);

// 開始 5000 円 → 600 秒で下限 3000 円 → 900 秒で終了。既定は競り中（300 秒前に開始）
function lot(overrides: Partial<Lot>): Lot {
  return {
    id: "x",
    seller: "山田水産",
    species: "ノドグロ",
    amount_kg: 2.5,
    method: "神経締め",
    origin: "石川県",
    landed_at: at(-3600).toISOString(),
    start_price: 5000,
    floor_price: 3000,
    starts_at: at(-300).toISOString(),
    duration_sec: 900,
    decline_sec: 600,
    description: null,
    buyer: null,
    buyer_region: null,
    buyer_kind: "business",
    sold_price: null,
    sold_at: null,
    created_at: at(-400).toISOString(),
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

const waiting = { starts_at: at(300).toISOString() };
const ended = { starts_at: at(-1000).toISOString() }; // 開始 1000 秒前、長さ 900 秒
const sold = { sold_at: at(-100).toISOString(), buyer: "x", sold_price: 4000 };

describe("summarizeBoard", () => {
  it("魚種が空（空白だけも）なら null", () => {
    expect(summarizeBoard([lot({})], "", NOW)).toBeNull();
    expect(summarizeBoard([lot({})], "  　", NOW)).toBeNull();
  });

  it("該当するロットが無ければ、すべて 0", () => {
    expect(summarizeBoard([lot({ species: "ブリ" })], "ノドグロ", NOW)).toEqual({
      demand: 0,
      supply: { count: 0, totalKg: 0, prices: [] },
    });
  });

  it("需要は、売約済み以外の同魚種ロットの「食べたい」を合計する", () => {
    const lots = [
      lot({ id: "a", wants_count: 3 }), // 競り中
      lot({ id: "b", wants_count: 2, ...waiting }), // 待機中
      lot({ id: "c", wants_count: 4, ...ended }), // 終了（売れ残り）も数える
      lot({ id: "d", wants_count: 9, ...sold }), // 売約済みは数えない
      lot({ id: "e", wants_count: 7, species: "ブリ" }), // 別の魚種
    ];
    expect(summarizeBoard(lots, "ノドグロ", NOW)?.demand).toBe(9);
  });

  it("供給は、待機中と出品中だけを数える（終了・売約済みは入れない）", () => {
    const lots = [
      lot({ id: "a", amount_kg: 2.5 }),
      lot({ id: "b", amount_kg: 1.2, ...waiting }),
      lot({ id: "c", amount_kg: 10, ...ended }),
      lot({ id: "d", amount_kg: 10, ...sold }),
    ];
    const s = summarizeBoard(lots, "ノドグロ", NOW);
    expect(s?.supply.count).toBe(2);
    expect(s?.supply.totalKg).toBeCloseTo(3.7);
  });

  it("供給の現在値は currentPrice と同じで、安い順に並ぶ", () => {
    const a = lot({ id: "a" }); // 開始 300 秒後：4000 円
    const b = lot({ id: "b", starts_at: at(-600).toISOString() }); // 下限で止まる：3000 円
    const c = lot({ id: "c", ...waiting }); // 待機中：開始価格 5000 円
    const s = summarizeBoard([a, b, c], "ノドグロ", NOW);
    expect(s?.supply.prices).toEqual([
      currentPrice(b, NOW),
      currentPrice(a, NOW),
      currentPrice(c, NOW),
    ]);
    expect(s?.supply.prices).toEqual([3000, 4000, 5000]);
  });

  it("表記ゆれがあっても同じ魚種として数える", () => {
    const lots = [
      lot({ id: "a", species: "のどぐろ", wants_count: 1 }),
      lot({ id: "b", species: " ノドグロ ", wants_count: 2 }),
      lot({ id: "c", species: "ﾉﾄﾞｸﾞﾛ", wants_count: 4 }),
    ];
    const s = summarizeBoard(lots, "ノドグロ", NOW);
    expect(s?.demand).toBe(7);
    expect(s?.supply.count).toBe(3);
  });

  it("入力側の表記ゆれも吸収する", () => {
    const lots = [lot({ wants_count: 5 })];
    expect(summarizeBoard(lots, "のどぐろ", NOW)?.demand).toBe(5);
  });
});
