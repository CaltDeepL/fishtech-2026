import { describe, expect, it } from "vitest";
import {
  MIN_DATA_MONTHS,
  POPULAR_MIN_WANTS,
  RARE_RATIO,
  SEASON_RATIO,
  badgesFor,
  brandBadge,
  brandBadges,
  isPopular,
  judgeSeason,
} from "./badges";
import { createMonthlyLookup, type PricesData } from "./prices";
import pricesJson from "@/data/prices.json";

// 12 か月すべて 100 kg の魚（月平均 100 kg）。overrides で月ごとに差し替える
const monthly = (overrides: Record<number, number>): number[] => {
  const base = Array.from({ length: 12 }, () => 100);
  for (const [m, kg] of Object.entries(overrides)) base[Number(m) - 1] = kg;
  return base;
};

describe("judgeSeason", () => {
  it("しきい値は 1.5 倍と 0.5 倍", () => {
    expect(SEASON_RATIO).toBe(1.5);
    expect(RARE_RATIO).toBe(0.5);
  });

  it("月平均の 1.5 倍ちょうどなら旬、それ未満ならなし", () => {
    // 3 月 11 kg、ほかの 11 か月 7 kg → 合計 88、月平均 7.333…、11 ÷ 7.333… = 1.5 ちょうど
    const exact = Array.from({ length: 12 }, () => 7);
    exact[2] = 11;
    expect(judgeSeason(exact, 3)).toBe("season");
    const under = [...exact];
    under[2] = 10.9;
    expect(judgeSeason(under, 3)).toBeNull();
  });

  it("月平均の 0.5 倍ちょうどなら めずらしい、それより多ければなし", () => {
    // 5 月 11 kg、ほかの 11 か月 23 kg → 合計 264、月平均 22、11 ÷ 22 = 0.5 ちょうど
    const exact = Array.from({ length: 12 }, () => 23);
    exact[4] = 11;
    expect(judgeSeason(exact, 5)).toBe("rare");
    const over = [...exact];
    over[4] = 11.1;
    expect(judgeSeason(over, 5)).toBeNull();
  });

  it("水揚げのある月が 3 か月未満の魚は、旬もめずらしいも出さない", () => {
    expect(MIN_DATA_MONTHS).toBe(3);
    const only = (months: Record<number, number>) =>
      Array.from({ length: 12 }, (_, i) => months[i + 1] ?? 0);
    // 1 か月だけ・2 か月だけ：その月は月平均の 12 倍・8 倍だが、根拠が薄いので出さない
    expect(judgeSeason(only({ 3: 100 }), 3)).toBeNull();
    expect(judgeSeason(only({ 3: 100, 4: 100 }), 3)).toBeNull();
    // 3 か月あれば判定する（3 月は月平均の 4 倍 → 旬）
    expect(judgeSeason(only({ 3: 100, 4: 10, 5: 10 }), 3)).toBe("season");
  });

  it("その月のデータが無い（0 kg）なら、旬でもめずらしいでもない", () => {
    const m = monthly({ 6: 0 });
    expect(judgeSeason(m, 6)).toBeNull();
  });

  it("月が 1〜12 の整数でなければなし", () => {
    const m = monthly({});
    expect(judgeSeason(m, 0)).toBeNull();
    expect(judgeSeason(m, 13)).toBeNull();
    expect(judgeSeason(m, 1.5)).toBeNull();
  });

  it("水揚げ量が全部 0 ならなし", () => {
    expect(judgeSeason(Array.from({ length: 12 }, () => 0), 1)).toBeNull();
  });

  it("魚種のデータが無い（null）ならなし", () => {
    expect(judgeSeason(null, 1)).toBeNull();
  });
});

describe("isPopular", () => {
  it("食べたいがしきい値ちょうどなら人気、1 つ少なければなし", () => {
    expect(isPopular(POPULAR_MIN_WANTS)).toBe(true);
    expect(isPopular(POPULAR_MIN_WANTS - 1)).toBe(false);
    expect(isPopular(POPULAR_MIN_WANTS + 10)).toBe(true);
  });
});

describe("badgesFor（実データ prices.json）", () => {
  const lookup = createMonthlyLookup(pricesJson satisfies PricesData);
  const nov = new Date(2026, 10, 15); // 11 月（ローカル）

  it("サケは 11 月が旬。根拠に期間と倍率が入る", () => {
    const badges = badgesFor({ species: "サケ", wantsCount: 0 }, nov, lookup);
    expect(badges.map((b) => b.kind)).toEqual(["season"]);
    expect(badges[0].label).toBe("旬");
    expect(badges[0].reason).toContain("2022〜2025 年の石川県の水揚げ");
    expect(badges[0].reason).toContain("1.5 倍以上");
    expect(badges[0].reason).toContain("水揚げの無い月は 0 kg として計算");
  });

  it("ケンサキイカは 12 月がめずらしい。根拠に期間と半分以下が入る", () => {
    const dec = new Date(2026, 11, 15);
    const badges = badgesFor(
      { species: "ケンサキイカ", wantsCount: 0 },
      dec,
      lookup,
    );
    expect(badges.map((b) => b.kind)).toEqual(["rare"]);
    expect(badges[0].label).toBe("めずらしい");
    expect(badges[0].reason).toContain("2022〜2025 年の石川県の水揚げ");
    expect(badges[0].reason).toContain("0.5 倍以下");
  });

  it("表記ゆれ（ひらがな）でも引ける", () => {
    const badges = badgesFor({ species: "さけ", wantsCount: 0 }, nov, lookup);
    expect(badges.map((b) => b.kind)).toEqual(["season"]);
  });

  it("prices.json に無い魚種は、旬・めずらしいを出さない", () => {
    expect(
      badgesFor({ species: "ないさかな", wantsCount: 0 }, nov, lookup),
    ).toEqual([]);
  });

  it("人気は旬と重なってよい。順は 旬 → 人気", () => {
    const badges = badgesFor(
      { species: "サケ", wantsCount: POPULAR_MIN_WANTS },
      nov,
      lookup,
    );
    expect(badges.map((b) => b.kind)).toEqual(["season", "popular"]);
    expect(badges[1].label).toBe("人気");
    expect(badges[1].reason).toContain(String(POPULAR_MIN_WANTS));
  });

  it("人気だけでも出る（データの無い魚種）", () => {
    const badges = badgesFor(
      { species: "ないさかな", wantsCount: POPULAR_MIN_WANTS },
      nov,
      lookup,
    );
    expect(badges.map((b) => b.kind)).toEqual(["popular"]);
  });
});

describe("brandBadge / brandBadges（#62）", () => {
  it("ブランドなし・許可外は null（brandBadges は空）", () => {
    expect(brandBadge(null)).toBeNull();
    expect(brandBadge(undefined)).toBeNull();
    expect(brandBadge("kaga")).toBeNull();
    expect(brandBadges(null)).toEqual([]);
  });

  it("表示名のバッジ。根拠に「出品者が申告」・時期の目安、出典を添える", () => {
    const b = brandBadge("wajima_awabi");
    expect(b?.kind).toBe("brand");
    expect(b?.label).toBe("輪島海女採りあわび");
    expect(b?.reason).toContain("出品者が申告");
    expect(b?.reason).toContain("百万石の極み");
    expect(b?.reason).toContain("7〜9 月");
    expect(b?.source?.url).toMatch(/^https:\/\//);
    expect(b?.source?.label).toBeTruthy();
    expect(brandBadges("kano_gani")).toHaveLength(1);
  });

  it("badgesFor の判定には混ぜない（brand は badgesFor から出ない）", () => {
    const badges = badgesFor({ species: "ズワイガニ", wantsCount: 99 }, new Date(2025, 10, 15));
    expect(badges.map((b) => b.kind)).not.toContain("brand");
  });
});
