import { portionKg, portionsAllSold, type Lot } from "./auction";

// 「今日」は日本時間の 0 時から。端末のタイムゾーンや夏時間に依存させない（日本は UTC+9 固定）
const DAY_MS = 24 * 3600 * 1000;
const JST_OFFSET_MS = 9 * 3600 * 1000;

export function startOfTodayJst(now: Date): Date {
  const shifted = now.getTime() + JST_OFFSET_MS;
  return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - JST_OFFSET_MS);
}

export type TodaySummary = {
  listed: number; // 今日出品したロットの数
  soldCount: number; // 今日売れたロットの数（前日に出した分も含む）。小分けは、全部売れた日（最後の 1 つが売れた日）に 1 件
  soldKg: number; // 今日売れた量の合計（kg）。小分けは、今日売れた小分けの分（ロットの量 ÷ 分ける数 × 個数）
  wants: number; // 今日出品したロットの「食べたい」の合計（端末数の合計）
};

// 画面が持つ lots（最新 LOTS_LIMIT 件）から数える。売れた金額は集計しない
export function summarizeToday(lots: Lot[], now: Date): TodaySummary {
  const start = startOfTodayJst(now).getTime();
  const isToday = (iso: string | null) =>
    iso !== null && new Date(iso).getTime() >= start;

  const result: TodaySummary = { listed: 0, soldCount: 0, soldKg: 0, wants: 0 };
  for (const lot of lots) {
    if (isToday(lot.created_at)) {
      result.listed += 1;
      result.wants += lot.wants_count;
    }
    if (isToday(lot.sold_at)) {
      // 業者が競りで丸ごと買った（lots.sold_at）
      result.soldCount += 1;
      result.soldKg += lot.amount_kg;
      continue;
    }
    // 消費者が小分けを買った（lot_portions。#66）。lots.sold_at は空のまま
    const todays = lot.lot_portions.filter((p) => isToday(p.sold_at));
    result.soldKg += todays.length * portionKg(lot.amount_kg, lot.portions);
    if (portionsAllSold(lot.lot_portions)) {
      const last = Math.max(
        ...lot.lot_portions.map((p) => new Date(p.sold_at as string).getTime()),
      );
      if (last >= start) result.soldCount += 1;
    }
  }
  return result;
}
