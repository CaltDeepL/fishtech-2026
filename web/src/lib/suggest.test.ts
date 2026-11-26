import { describe, expect, test } from "vitest";
import type { PastPrice } from "./prices";
import { FLOOR_FACTOR, START_FACTOR, suggestPrices } from "./suggest";

const past = (yenPerKg: number): PastPrice => ({
  yenPerKg,
  totalKg: 1000,
  years: 4,
  period: [2022, 2025],
});

describe("suggestPrices", () => {
  test("係数は開始 1.3 倍・下限 0.8 倍", () => {
    expect(START_FACTOR).toBe(1.3);
    expect(FLOOR_FACTOR).toBe(0.8);
  });

  test("単価 47 円/kg・量 10kg → 開始 611 円・下限 376 円（ロット全体）、単価ぶんも出る", () => {
    expect(suggestPrices(past(47), 10)).toEqual({
      perKg: { start: 61, floor: 38 },
      lot: { start: 611, floor: 376 },
    });
  });

  test("量が null なら、単価ぶんだけ出す", () => {
    expect(suggestPrices(past(1000), null)).toEqual({
      perKg: { start: 1300, floor: 800 },
      lot: null,
    });
  });

  test("量が 0 以下・NaN なら、ロット全体は出さない", () => {
    expect(suggestPrices(past(1000), 0).lot).toBeNull();
    expect(suggestPrices(past(1000), -1).lot).toBeNull();
    expect(suggestPrices(past(1000), Number.NaN).lot).toBeNull();
  });

  test("ごく少ない量でも 1 円以上（validateLotForm の下限に合わせる）", () => {
    const { lot } = suggestPrices(past(10), 0.01);
    expect(lot).toEqual({ start: 1, floor: 1 });
  });

  test("下限は開始以下", () => {
    for (const y of [1, 7, 47, 1234]) {
      const { perKg, lot } = suggestPrices(past(y), 3.3);
      expect(perKg.floor).toBeLessThanOrEqual(perKg.start);
      expect(lot!.floor).toBeLessThanOrEqual(lot!.start);
    }
  });
});
