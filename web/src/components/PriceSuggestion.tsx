import { kg, yen } from "@/lib/format";
import { lookupPrice, type PriceLookup } from "@/lib/prices";
import { FLOOR_FACTOR, START_FACTOR, suggestPrices } from "@/lib/suggest";

type Props = {
  species: string; // 出品フォームの魚種（自由入力）
  month: number; // 1〜12。過去の水揚げを引く月
  amountKg: string; // 出品フォームの量（入力途中の文字列）
  lookup?: PriceLookup; // テストで差し替える
};

// LotForm の validateLotForm と同じ。"1e3" や "0x10" は量として扱わない
function parseAmount(s: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(s.trim())) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

// 出品者向けの開始価格・下限価格の目安。過去の水揚げ単価（円/kg）に係数を掛けた値で、
// 出品の値そのものは入れない（出品者が自分で入れる）。魚種が空なら何も出さない
export function PriceSuggestion({
  species,
  month,
  amountKg,
  lookup = lookupPrice,
}: Props) {
  const name = species.trim();
  if (name === "") return null;
  const past = lookup(species, month);

  return (
    <section
      role="region"
      aria-label="価格の目安"
      className="flex flex-col gap-1.5 rounded-xl border border-primary/15 bg-ai-soft/60 p-3 text-sm"
    >
      {past ? (
        <Found past={past} month={month} amount={parseAmount(amountKg)} />
      ) : (
        <p>
          {name}の {month} 月は過去の水揚げデータがないため、目安を出せません
        </p>
      )}
    </section>
  );
}

function Found({
  past,
  month,
  amount,
}: {
  past: NonNullable<ReturnType<PriceLookup>>;
  month: number;
  amount: number | null;
}) {
  const { perKg, lot } = suggestPrices(past, amount);
  const [from, to] = past.period;
  return (
    <>
      {lot ? (
        <p className="text-base font-bold text-primary">
          ロット全体の目安：開始 {yen(lot.start)}・下限 {yen(lot.floor)}
        </p>
      ) : (
        <p>量（kg）を入れると、ロット全体の目安が出ます</p>
      )}
      <p>
        1 kg あたり：開始 {yen(perKg.start)}/kg・下限 {yen(perKg.floor)}/kg
      </p>
      <p className="text-muted-foreground">
        根拠：{from}〜{to} 年の {month} 月（{past.years} 年分）の水揚げ単価の
        数量加重平均 {yen(past.yenPerKg)}/kg に、 開始は {START_FACTOR}{" "}
        倍・下限は {FLOOR_FACTOR} 倍を掛けています
      </p>
      <p className="text-muted-foreground">
        同じ期間の水揚げ量：合計 {kg(past.totalKg)}
      </p>
      <p className="text-xs text-muted-foreground">
        水揚げ単価は産地の浜値で、豊洲での売値ではありません
      </p>
    </>
  );
}
