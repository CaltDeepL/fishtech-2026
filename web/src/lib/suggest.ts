import type { PastPrice } from "./prices";

// 過去の平均単価（円/kg）に掛ける係数。根拠のある値ではなく仮置き（水揚げ単価は産地の浜値で、
// 豊洲での売値ではない）。直すときはここだけ直す。画面の文言もこの値から作る
export const START_FACTOR = 1.3;
export const FLOOR_FACTOR = 0.8;

export type PriceRange = { start: number; floor: number };

export type Suggestion = {
  perKg: PriceRange; // 円/kg
  lot: PriceRange | null; // ロット全体の円。量が正の数でないとき null
};

// 1 円未満にならないようにする（validateLotForm は 1 円以上を求める）
const yenOf = (n: number) => Math.max(1, Math.round(n));

export function suggestPrices(
  past: PastPrice,
  amountKg: number | null,
): Suggestion {
  const perKg = {
    start: yenOf(past.yenPerKg * START_FACTOR),
    floor: yenOf(past.yenPerKg * FLOOR_FACTOR),
  };
  const hasAmount =
    amountKg !== null && Number.isFinite(amountKg) && amountKg > 0;
  return {
    perKg,
    lot: hasAmount
      ? {
          start: yenOf(past.yenPerKg * amountKg * START_FACTOR),
          floor: yenOf(past.yenPerKg * amountKg * FLOOR_FACTOR),
        }
      : null,
  };
}
