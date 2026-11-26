import { useRef, useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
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
import { formatDateTime } from "@/lib/format";
import type { BuyResult } from "@/lib/lots";
import { lotUrl } from "@/lib/route";
import { QrPanel } from "@/components/QrDialog";

type Props = {
  lots: Lot[];
  now: Date; // 画面全体で 1 つの時計（useNow）を渡す。テストでは固定する
  loading?: boolean;
  error?: string | null;
  onBuy?: (lot: Lot) => Promise<BuyResult>; // 渡されたときだけ、競り中のカードに「買う」を出す
};

type Notice = { tone: "ok" | "ng"; text: string };

const TABS: { key: Tab; label: string }[] = [
  { key: "active", label: "競り中" },
  { key: "waiting", label: "待機中" },
  { key: "ended", label: "終了" },
];

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

function noticeOf(lot: Lot, result: BuyResult): Notice {
  switch (result.status) {
    case "bought":
      return {
        tone: "ok",
        text: `${lot.species}を ${yen(result.price)} で購入しました`,
      };
    case "sold_out":
      return { tone: "ng", text: `${lot.species}は売り切れです` };
    case "closed":
      return { tone: "ng", text: `${lot.species}は受付時間外です` };
    case "error":
      return { tone: "ng", text: result.error };
  }
}

function LotCard({
  lot,
  now,
  onBuy,
  buying,
}: {
  lot: Lot;
  now: Date;
  onBuy?: () => void;
  buying: boolean;
}) {
  const [showQr, setShowQr] = useState(false);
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
      {/* 件数は端末数（ADR 0001）。カードごとに読み上げると騒がしいので aria-live は付けない */}
      <p className="text-sm tabular-nums">食べたい {lot.wants_count}</p>
      {status === "active" && onBuy && (
        <Button
          size="lg"
          className="h-11 w-full text-base"
          aria-label={`${lot.species}を買う`}
          disabled={buying}
          onClick={onBuy}
        >
          買う
        </Button>
      )}
      <Button
        variant="outline"
        size="lg"
        className="h-11 w-full text-base"
        aria-expanded={showQr}
        aria-label={`${lot.species}の QR を${showQr ? "閉じる" : "出す"}`}
        onClick={() => setShowQr((v) => !v)}
      >
        {showQr ? "QR を閉じる" : "QR を出す"}
      </Button>
      {showQr && (
        <QrPanel
          url={lotUrl(window.location.origin, lot.id)}
          label={lot.species}
        />
      )}
    </li>
  );
}

export function LotList({
  lots,
  now,
  loading = false,
  error = null,
  onBuy,
}: Props) {
  const [tab, setTab] = useState<Tab>("active");
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = useRef(false); // state の反映を待たずに二重送信を止める
  const groups = groupLots(lots, now);
  const shown = groups[tab];

  // 購入後は、買ったカードが「終了」タブへ移る。結果はタブの外（上）に出す
  async function handleBuy(lot: Lot) {
    if (!onBuy || busy.current) return;
    busy.current = true;
    setBuying(true);
    setNotice(null);
    try {
      setNotice(noticeOf(lot, await onBuy(lot)));
    } catch (e) {
      console.error("購入の呼び出しで例外", e);
      setNotice({
        tone: "ng",
        text: "購入できませんでした。一覧を更新して確かめてください",
      });
    } finally {
      busy.current = false;
      setBuying(false);
    }
  }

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
            onClick={() => {
              setTab(key);
              setNotice(null); // 古い結果を残さない
            }}
            className={cn(
              "h-11 rounded-md text-base font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === key ? "bg-background shadow-sm" : "text-muted-foreground",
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
      {/* 読み上げが効くよう、結果の領域は常に描画し、中身だけ差し替える */}
      <div role="status" aria-live="polite">
        {notice && (
          <p
            className={cn(
              "text-base font-medium",
              notice.tone === "ng" && "text-destructive",
            )}
          >
            {notice.text}
          </p>
        )}
      </div>
      <div role="tabpanel" id="lots-panel" aria-labelledby={`lots-tab-${tab}`}>
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {loading ? "読み込み中…" : "いまはありません"}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((lot) => (
              <LotCard
                key={lot.id}
                lot={lot}
                now={now}
                buying={buying}
                onBuy={onBuy ? () => void handleBuy(lot) : undefined}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
