import type { Lot } from "@/lib/auction";
import { kg } from "@/lib/format";
import { summarizeToday } from "@/lib/summary";

type Props = {
  lots: Lot[]; // App が持っている最新の一覧（#11 のリアルタイム更新でそのまま変わる）
  now: Date;
};

// 業者版の上に出す、今日（日本時間 0 時から）の成果。売れた金額は出さない
export function TodaySummary({ lots, now }: Props) {
  const s = summarizeToday(lots, now);
  const items: { label: string; value: string }[] = [
    { label: "出品", value: `${s.listed} 件` },
    { label: "売れた", value: `${s.soldCount} 件` },
    { label: "売れた量", value: kg(s.soldKg) },
    { label: "食べたい", value: `${s.wants}` },
  ];

  return (
    <section
      role="region"
      aria-label="今日の成果"
      className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3"
    >
      <dl className="grid grid-cols-2 gap-2">
        {items.map(({ label, value }) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        今日は日本時間の 0 時から。「食べたい」は今日出品した分。数字は直近 50
        件の範囲
      </p>
    </section>
  );
}
