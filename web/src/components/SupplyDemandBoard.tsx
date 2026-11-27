import { LOTS_LIMIT, type Lot } from "@/lib/auction";
import { summarizeBoard } from "@/lib/board";
import { kg, yen } from "@/lib/format";

type Props = {
  species: string; // 出品フォームの魚種（自由入力）
  lots: Lot[]; // App が持っている最新の一覧（#11 のリアルタイム更新でそのまま変わる）
  now: Date;
};

// 出品者向けの需給ボード。魚種が空なら何も出さない。
// 供給の値段は lots の値のまま（円/kg か全体かは lots では決まっていない）。
// 過去の水揚げ単価は価格の目安（PriceSuggestion）が出すので、ここでは出さない
export function SupplyDemandBoard({ species, lots, now }: Props) {
  const summary = summarizeBoard(lots, species, now);
  if (!summary) return null;
  const { demand, supply } = summary;
  const lowest = supply.prices[0];
  const highest = supply.prices[supply.prices.length - 1];

  return (
    <section
      role="region"
      aria-label="需給ボード"
      className="flex flex-col gap-3 rounded-xl border border-primary/15 bg-ai-soft/60 p-3 text-sm"
    >
      <dl className="flex flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <dt className="font-medium">食べたい（需要）</dt>
          <dd>{demand} 件</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="font-medium">いま出品中（供給）</dt>
          <dd>
            {supply.count === 0 ? (
              "いま出品中はありません"
            ) : (
              <>
                出品中 {supply.count} 件・合計 {kg(supply.totalKg)}・現在の値段{" "}
                {lowest === highest
                  ? yen(lowest)
                  : `${yen(lowest)}〜${yen(highest)}`}
              </>
            )}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        食べたい・出品中は、直近 {LOTS_LIMIT} 件の出品を数えています
      </p>
    </section>
  );
}
