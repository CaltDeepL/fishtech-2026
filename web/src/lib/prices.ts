import pricesJson from "@/data/prices.json";
import { normalizeSpecies, speciesAliases } from "./species";

// data/prices.json の形（生成は scripts/build_prices.py。web/src/data/ にコピーを同梱している）
type PriceCell = { yen_per_kg: number; total_kg: number; years: number };
export type PricesData = {
  meta: { period: number[] }; // [開始年, 終了年]
  prices: Record<string, Record<string, PriceCell>>;
};

export type PastPrice = {
  yenPerKg: number; // 円/kg（数量加重平均）
  totalKg: number; // 期間中の合計水揚げ量
  years: number; // 水揚げがあった年数
  period: [number, number]; // 集計した期間（年）。例：[2022, 2025]
};

export type PriceLookup = (species: string, month: number) => PastPrice | null;

// 正規化した魚種名 → prices のキー。キーそのものを先に入れ、別名は空いているところにだけ入れる。
// 単価の引き（createPriceLookup）と月別水揚げ量の引き（createMonthlyLookup）で同じ解決を使う
function buildSpeciesIndex(data: PricesData): Map<string, string> {
  const index = new Map<string, string>();
  const keys = Object.keys(data.prices);
  for (const key of keys) index.set(normalizeSpecies(key), key);
  for (const key of keys) {
    for (const alias of speciesAliases(key)) {
      if (!index.has(alias)) index.set(alias, key);
    }
  }
  return index;
}

// 魚種名（表記ゆれ・別名つき）と月（1〜12）から、その月の過去の単価を引く。
// データが無い（魚種が無い・その月が無い）ときは null
export function createPriceLookup(data: PricesData): PriceLookup {
  const [from, to] = data.meta.period;
  const index = buildSpeciesIndex(data);

  return (species, month) => {
    if (!Number.isInteger(month) || month < 1 || month > 12) return null;
    const key = index.get(normalizeSpecies(species));
    if (key === undefined) return null;
    const cell = Object.hasOwn(data.prices[key], String(month))
      ? data.prices[key][String(month)]
      : undefined;
    if (!cell) return null;
    return {
      yenPerKg: cell.yen_per_kg,
      totalKg: cell.total_kg,
      years: cell.years,
      period: [from, to],
    };
  };
}

export type MonthlyKg = {
  monthlyKg: number[]; // 1〜12 月の水揚げ量（kg）。インデックス 0 が 1 月。データの無い月は 0
  period: [number, number]; // 集計した期間（年）。例：[2022, 2025]
};

export type MonthlyLookup = (species: string) => MonthlyKg | null;

// 魚種名（表記ゆれ・別名つき）から、月ごとの水揚げ量（total_kg）を 12 か月分で返す（旬・めずらしいの判定用）。
// 魚種が無いときは null
export function createMonthlyLookup(data: PricesData): MonthlyLookup {
  const [from, to] = data.meta.period;
  const index = buildSpeciesIndex(data);
  return (species) => {
    const key = index.get(normalizeSpecies(species));
    if (key === undefined) return null;
    const months = data.prices[key];
    const monthlyKg = Array.from({ length: 12 }, (_, i) => {
      const month = String(i + 1);
      return Object.hasOwn(months, month) ? months[month].total_kg : 0;
    });
    return { monthlyKg, period: [from, to] };
  };
}

export const lookupPrice = createPriceLookup(pricesJson satisfies PricesData);
export const lookupMonthly = createMonthlyLookup(pricesJson satisfies PricesData);
