import { useState } from "react";
import { cn } from "cn";
import {
  currentPrice,
  formatCountdown,
  groupLots,
  lotStatus,
  reachedFloor,
  secondsUntilEnd,
  secondsUntilStart,
  type Lot,
  type Tab,
} from "@/lib/auction";

type Props = {
  lots: Lot[];
  now: Date; // 画面全体で 1 つの時計（useNow）を渡す。テストでは固定する
  loading?: boolean;
  error?: string | null;
};

const TABS: { key: Tab; label: string }[] = [
  { key: "active", label: "競り中" },
  { key: "waiting", label: "待機中" },
  { key: "ended", label: "終了" },
];

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

const pad = (n: number) => String(n).padStart(2, "0");
const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function LotCard({ lot, now }: { lot: Lot; now: Date }) {
  const status = lotStatus(lot, now);
  const price =
    status === "sold" && lot.sold_price !== null
      ? lot.sold_price
      : currentPrice(lot, now);

  return (
    <li
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-4",
        (status === "ended" || status === "sold") && "opacity-60",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">{lot.species}</h3>
        <span className="text-sm text-muted-foreground">
          {lot.amount_kg} kg
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        {lot.method}・{lot.origin}・水揚げ {formatDateTime(lot.landed_at)}
      </p>
      <p className="text-3xl font-bold tabular-nums">{yen(price)}</p>
      <p className="text-sm">
        {status === "waiting" &&
          `開始まで ${formatCountdown(secondsUntilStart(lot, now))}`}
        {status === "active" &&
          `${reachedFloor(lot, now) ? "下限価格で止まっています" : "値下げ中"}・終了まで ${formatCountdown(secondsUntilEnd(lot, now))}`}
        {status === "ended" && "終了"}
        {status === "sold" && "売約済み"}
      </p>
    </li>
  );
}

export function LotList({ lots, now, loading = false, error = null }: Props) {
  const [tab, setTab] = useState<Tab>("active");
  const groups = groupLots(lots, now);
  const shown = groups[tab];

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label="ロットの状態"
        className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
      >
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`lots-tab-${key}`}
            aria-selected={tab === key}
            aria-controls="lots-panel"
            onClick={() => setTab(key)}
            className={cn(
              "h-11 rounded-md text-base font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === key
                ? "bg-background shadow-sm"
                : "text-muted-foreground",
            )}
          >
            {label}（{groups[key].length}）
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div
        role="tabpanel"
        id="lots-panel"
        aria-labelledby={`lots-tab-${tab}`}
      >
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {loading ? "読み込み中…" : "いまはありません"}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((lot) => (
              <LotCard key={lot.id} lot={lot} now={now} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
