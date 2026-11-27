import { describe, expect, it } from "vitest";
import {
  createMonthlyLookup,
  createPriceLookup,
  lookupPrice,
  type PricesData,
} from "./prices";

const data: PricesData = {
  meta: { period: [2022, 2025] },
  prices: {
    "ノドグロ(アカムツ)": {
      "7": { yen_per_kg: 6664, total_kg: 15307.4, years: 4 },
      "8": { yen_per_kg: 6733, total_kg: 15277.3, years: 3 },
    },
    ブリ: { "1": { yen_per_kg: 900, total_kg: 5000, years: 4 } },
    "ガンド(ブリ)": { "1": { yen_per_kg: 111, total_kg: 100, years: 2 } },
    マダイ: { "3": { yen_per_kg: 1500, total_kg: 2000, years: 4 } },
  },
};

describe("createPriceLookup", () => {
  const lookup = createPriceLookup(data);

  it("魚種と月で単価・数量・年数・期間を返す", () => {
    expect(lookup("マダイ", 3)).toEqual({
      yenPerKg: 1500,
      totalKg: 2000,
      years: 4,
      period: [2022, 2025],
    });
  });

  it("括弧つきのキーは、どちらの名前でも引ける", () => {
    const a = lookup("ノドグロ", 7);
    expect(a?.yenPerKg).toBe(6664);
    expect(lookup("アカムツ", 7)).toEqual(a);
    expect(lookup("ノドグロ(アカムツ)", 7)).toEqual(a);
  });

  it("表記ゆれ（ひらがな・全角空白・半角カナ）でも引ける", () => {
    expect(lookup("のどぐろ", 7)?.yenPerKg).toBe(6664);
    expect(lookup(" あかむつ ", 7)?.yenPerKg).toBe(6664);
    expect(lookup("ﾏﾀﾞｲ", 3)?.yenPerKg).toBe(1500);
  });

  it("別名が他のキーと重なるときは、キーそのものを優先する", () => {
    // 「ガンド(ブリ)」の別名「ブリ」より、キー「ブリ」が先
    expect(lookup("ブリ", 1)?.yenPerKg).toBe(900);
    expect(lookup("ガンド", 1)?.yenPerKg).toBe(111);
  });

  it("その月のデータが無ければ null", () => {
    expect(lookup("マダイ", 4)).toBeNull();
    expect(lookup("ノドグロ", 9)).toBeNull();
  });

  it("存在しない魚種・空欄・範囲外の月は null", () => {
    expect(lookup("存在しない魚", 3)).toBeNull();
    expect(lookup("", 3)).toBeNull();
    expect(lookup("マダイ", 0)).toBeNull();
    expect(lookup("マダイ", 13)).toBeNull();
    expect(lookup("マダイ", 3.5)).toBeNull();
  });

  it("魚種名が Object のプロパティ名と同じでも落ちない", () => {
    expect(lookup("constructor", 3)).toBeNull();
    expect(lookup("__proto__", 3)).toBeNull();
    expect(lookup("toString", 3)).toBeNull();
  });
});

describe("同梱の prices.json（実データ）", () => {
  it("ノドグロとアカムツは同じ結果になる", () => {
    const a = lookupPrice("ノドグロ", 7);
    expect(a).not.toBeNull();
    expect(lookupPrice("アカムツ", 7)).toEqual(a);
    expect(a?.period).toEqual([2022, 2025]);
  });
});

describe("createMonthlyLookup", () => {
  const lookup = createMonthlyLookup(data);

  it("魚種の 12 か月分の水揚げ量（kg）と期間を返す。データの無い月は 0", () => {
    const r = lookup("ノドグロ");
    expect(r?.period).toEqual([2022, 2025]);
    expect(r?.monthlyKg).toHaveLength(12);
    expect(r?.monthlyKg[6]).toBe(15307.4); // 7 月
    expect(r?.monthlyKg[7]).toBe(15277.3); // 8 月
    expect(r?.monthlyKg[0]).toBe(0);
  });

  it("括弧つきキー・表記ゆれでも、createPriceLookup と同じ魚種に当たる", () => {
    expect(lookup("アカムツ")).toEqual(lookup("ノドグロ(アカムツ)"));
    expect(lookup("のどぐろ")).toEqual(lookup("ノドグロ(アカムツ)"));
  });

  it("魚種が無ければ null", () => {
    expect(lookup("ないさかな")).toBeNull();
  });
});
