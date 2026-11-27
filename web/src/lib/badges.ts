import { BRANDS, BRAND_SOURCE } from "./brand.ts";
import { lookupMonthly, type MonthlyLookup } from "./prices";

// 魚のバッジ（#52）。しきい値と根拠の文は、ここだけで決める。
// 旬・めずらしいは、県の水揚げ量（prices.json の月ごとの total_kg）から。
// その魚の 12 か月の月平均（データの無い月は 0 kg）に対する、その月の水揚げ量の比で決める。
// 付きすぎ・付かなさすぎのときは、この定数だけ直す
export const SEASON_RATIO = 1.5; // 月平均のこの倍以上 → 旬
export const RARE_RATIO = 0.5; // 月平均のこの倍以下 → めずらしい
export const MIN_DATA_MONTHS = 3; // 水揚げのある月がこれ未満の魚は、旬・めずらしいを出さない（根拠が薄い）
export const POPULAR_MIN_WANTS = 5; // 「食べたい」がこの人数以上 → 人気

export type SeasonJudgement = "season" | "rare" | null;

// monthlyKg は 1〜12 月の水揚げ量（インデックス 0 が 1 月）。魚種のデータが無いときは null
export function judgeSeason(
  monthlyKg: number[] | null,
  month: number,
): SeasonJudgement {
  if (monthlyKg === null || monthlyKg.length !== 12) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const kg = monthlyKg[month - 1];
  if (!(kg > 0)) return null; // その月のデータが無い
  // 1〜2 か月しか水揚げが無い魚は、その月が必ず旬になってしまう
  if (monthlyKg.filter((k) => k > 0).length < MIN_DATA_MONTHS) return null;
  const total = monthlyKg.reduce((a, b) => a + b, 0);
  // kg ÷ (total ÷ 12) との比較を、割り算を避けて掛け算で行う（境界の誤差を避ける）
  if (kg * 12 >= SEASON_RATIO * total) return "season";
  if (kg * 12 <= RARE_RATIO * total) return "rare";
  return null;
}

export function isPopular(wantsCount: number): boolean {
  return wantsCount >= POPULAR_MIN_WANTS;
}

export type BadgeKind = "season" | "rare" | "popular" | "brand";
export type Badge = {
  kind: BadgeKind;
  label: string; // バッジに出す短い言葉
  reason: string; // しきい値と根拠（魚のページに出す）
  source?: { label: string; url: string }; // 出典（魚のページに、リンクで出す）
};

type Input = { species: string; wantsCount: number };

// 並びは 旬 → 人気 → めずらしい（旬とめずらしいは同時に付かない）
export function badgesFor(
  { species, wantsCount }: Input,
  now: Date,
  lookup: MonthlyLookup = lookupMonthly,
): Badge[] {
  const badges: Badge[] = [];
  const found = lookup(species);
  const season = judgeSeason(found?.monthlyKg ?? null, now.getMonth() + 1);
  const range = found ? `${found.period[0]}〜${found.period[1]} 年の石川県の水揚げ` : "";
  if (season === "season") {
    badges.push({
      kind: "season",
      label: "旬",
      reason: `${range}が、この魚の月平均（水揚げの無い月は 0 kg として計算）の ${SEASON_RATIO} 倍以上の月`,
    });
  }
  if (isPopular(wantsCount)) {
    badges.push({
      kind: "popular",
      label: "人気",
      reason: `「食べたい」が ${POPULAR_MIN_WANTS} 人以上`,
    });
  }
  if (season === "rare") {
    badges.push({
      kind: "rare",
      label: "めずらしい",
      reason: `${range}が、この魚の月平均（水揚げの無い月は 0 kg として計算）の ${RARE_RATIO} 倍以下の月`,
    });
  }
  return badges;
}

// ブランド（#62）のバッジ。出品者の申告なので、根拠にそう書く。ブランドなし・許可リスト外は null
export function brandBadge(code: string | null | undefined): Badge | null {
  const brand = BRANDS.find((b) => b.code === code);
  if (!brand) return null;
  return {
    kind: "brand",
    label: brand.label,
    reason: `出品者が申告したブランドです（このアプリでは認定を確かめていません）。石川県「百万石の極み」の認定品目で、出荷時期の目安は ${brand.season}`,
    source: BRAND_SOURCE,
  };
}

// 並べて使う用。ブランドなしは空の配列（旬・人気・めずらしいの判定には混ぜない）
export function brandBadges(code: string | null | undefined): Badge[] {
  const b = brandBadge(code);
  return b ? [b] : [];
}
