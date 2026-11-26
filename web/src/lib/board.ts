import { currentPrice, lotStatus, type Lot } from "./auction";
import { normalizeSpecies } from "./species";

export type BoardSummary = {
  // 同じ魚種の、売約済み以外のロットへの「食べたい」の合計（端末数の合計。終了・売れ残りも含む）
  demand: number;
  // いま買える・もうすぐ買える（待機中＋出品中）ロット
  supply: {
    count: number;
    totalKg: number;
    prices: number[]; // 各ロットの現在の値段（安い順）。単位は lots の値のまま
  };
};

// 画面に入っている lots（最新 LOTS_LIMIT 件）から、同じ魚種の需給を数える。
// 魚種は normalizeSpecies で比べる（出品は自由入力なので表記ゆれがある）。
// 魚種が空なら null（何も出さない）
export function summarizeBoard(
  lots: Lot[],
  species: string,
  now: Date,
): BoardSummary | null {
  const target = normalizeSpecies(species);
  if (target === "") return null;

  let demand = 0;
  let count = 0;
  let totalKg = 0;
  const prices: number[] = [];
  for (const lot of lots) {
    if (normalizeSpecies(lot.species) !== target) continue;
    const status = lotStatus(lot, now);
    if (status !== "sold") demand += lot.wants_count;
    if (status === "waiting" || status === "active") {
      count += 1;
      totalKg += lot.amount_kg;
      prices.push(currentPrice(lot, now));
    }
  }
  prices.sort((a, b) => a - b);
  return { demand, supply: { count, totalKg, prices } };
}
