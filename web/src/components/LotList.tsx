import { useRef, useState } from "react";
import { cn } from "cn";
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Heart,
  QrCode,
  Search,
  TrendingDown,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { LOT_SORTS, matchesQuery, sortLots, type LotSort } from "@/lib/search";
import { Button } from "@/components/ui/button";
import {
  consumerOffer,
  currentPrice,
  formatCountdown,
  groupLots,
  lotStatus,
  reachedFloor,
  secondsUntilEnd,
  secondsUntilOfferEnd,
  secondsUntilStart,
  type Lot,
  type Tab,
} from "@/lib/auction";
import { formatDateTime } from "@/lib/format";
import {
  DEFAULT_REGION,
  buyerFee,
  shippingLabel,
  type Region,
} from "@/lib/shipping";
import type { BuyResult } from "@/lib/lots";
import { lotUrl } from "@/lib/route";
import { reasonSummary } from "@/lib/wantReason";
import { LotPhoto } from "@/components/LotPhoto";
import { SellerBadge } from "@/components/SellerBadge";
import { QrPanel } from "@/components/QrPanel";

type Props = {
  lots: Lot[];
  now: Date; // 画面全体で 1 つの時計（useNow）を渡す。テストでは固定する
  loading?: boolean;
  error?: string | null;
  onBuy?: (lot: Lot) => Promise<BuyResult>; // 渡されたときだけ、競り中のカードに「買う」を出す
  region?: Region; // 買う側の届け先の地域。購入者負担のロットの送料の目安に使う（#44）
};

type Notice = { tone: "ok" | "ng"; text: string };

const TABS: { key: Tab; label: string }[] = [
  { key: "active", label: "競り中" },
  { key: "waiting", label: "待機中" },
  { key: "ended", label: "終了" },
];

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

function noticeOf(lot: Lot, result: BuyResult, region: Region): Notice {
  switch (result.status) {
    case "bought": {
      // 購入者負担なら、送料の目安も添える（送料は記録しない。#44 の範囲外）
      const fee = buyerFee(lot, region);
      return {
        tone: "ok",
        text:
          `${lot.species}を ${yen(result.price)} で購入しました` +
          (fee === null ? "" : `（別に送料 ${yen(fee)} の目安）`),
      };
    }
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
  region,
}: {
  lot: Lot;
  now: Date;
  onBuy?: () => void;
  buying: boolean;
  region: Region;
}) {
  const [showQr, setShowQr] = useState(false);
  const status = lotStatus(lot, now);
  const price =
    status === "sold" && lot.sold_price !== null
      ? lot.sold_price
      : currentPrice(lot, now);

  const closed = status === "ended" || status === "sold";
  // 売れ残って終了したあと 30 分は、消費者が下限価格で買える（#49）。業者には「消費者に開放中」と残り時間を出す
  const offerOpen = status === "ended" && consumerOffer(lot, now) === "open";
  // 購入者負担なら「価格＋送料」の合計も出す（値段が下がるのに合わせて毎秒変わる）
  const fee = buyerFee(lot, region);
  const buyerTotal = fee === null ? null : price + fee;
  const reasons = reasonSummary(lot.wants_by_reason);
  // 開始価格から下限価格まで、どこまで下がったか（0〜1）。見た目だけなので読み上げない
  const range = lot.start_price - lot.floor_price;
  const progress =
    range > 0 ? Math.min(1, Math.max(0, (lot.start_price - price) / range)) : 1;

  return (
    <li
      className={cn(
        "relative flex flex-col gap-3 overflow-hidden rounded-2xl border bg-card p-4 pl-5 shadow-sm",
        closed && "bg-muted/60 shadow-none",
      )}
    >
      {/* 左の帯で状態を見分ける：競り中＝朱、待機中＝藍、終了・売約＝灰 */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-1.5",
          status === "active" && "bg-shu",
          status === "waiting" && "bg-primary",
          closed && "bg-muted-foreground/30",
        )}
      />
      <LotPhoto
        url={lot.photo_url}
        alt={lot.species}
        className={cn(
          "aspect-[4/3] w-full rounded-xl",
          closed && "opacity-70 grayscale",
        )}
      />
      <div className="flex items-baseline justify-between gap-2">
        <h3
          className={cn("text-xl font-bold", closed && "text-muted-foreground")}
        >
          {lot.species}
        </h3>
        <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 text-sm font-semibold tabular-nums text-secondary-foreground">
          {lot.amount_kg} kg
        </span>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        {lot.method}・{lot.origin}・水揚げ {formatDateTime(lot.landed_at)}
      </p>
      <SellerBadge seller={lot.seller} profile={lot} />

      <div className="flex items-end justify-between gap-2">
        <p
          className={cn(
            "text-4xl leading-none font-bold tracking-tight tabular-nums",
            status === "active" && "text-shu",
            status === "waiting" && "text-primary",
            closed && "text-muted-foreground",
          )}
        >
          {yen(price)}
        </p>
        <p className="flex items-center gap-1 text-sm font-medium tabular-nums">
          <Heart
            className={cn(
              "size-4",
              lot.wants_count > 0
                ? "fill-shu text-shu"
                : "text-muted-foreground",
            )}
            aria-hidden
          />
          {/* 件数は端末数（ADR 0001）。カードごとに読み上げると騒がしいので aria-live は付けない */}
          <span>食べたい {lot.wants_count}</span>
        </p>
      </div>
      {reasons !== "" && (
        // 「どう食べたい」の内訳（#50）。仕入れと値付けの目安。理由なしの「食べたい」は件数にだけ入る
        <p className="-mt-2 text-right text-xs font-medium text-muted-foreground tabular-nums">
          {reasons}
        </p>
      )}
      <p className="-mt-1 flex flex-wrap gap-x-2 text-sm text-muted-foreground tabular-nums">
        <span>{shippingLabel(lot, region)}</span>
        {buyerTotal !== null && (
          <span className="font-medium text-foreground">
            合計 {yen(buyerTotal)}
          </span>
        )}
      </p>

      {(status === "active" || status === "waiting") && (
        <div className="flex flex-col gap-1">
          <div
            aria-hidden
            className="h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-1000 ease-linear",
                status === "active" ? "bg-shu" : "bg-primary/40",
              )}
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            開始 {yen(lot.start_price)} → 下限 {yen(lot.floor_price)}
          </p>
        </div>
      )}

      <p
        className={cn(
          "flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1 text-[13px] font-medium tabular-nums",
          status === "active" && "bg-shu/10 text-shu",
          status === "waiting" && "bg-ai-soft text-primary",
          closed && "bg-muted text-muted-foreground",
          offerOpen && "bg-shu/10 text-shu",
        )}
      >
        {status === "active" && <TrendingDown className="size-4" aria-hidden />}
        {status === "waiting" && <Clock className="size-4" aria-hidden />}
        {closed && <CircleCheck className="size-4" aria-hidden />}
        <span>
          {status === "waiting" &&
            `開始まで ${formatCountdown(secondsUntilStart(lot, now))}`}
          {status === "active" &&
            `${reachedFloor(lot, now) ? "下限価格で止まっています" : "値下げ中"}・終了まで ${formatCountdown(secondsUntilEnd(lot, now))}`}
          {status === "ended" &&
            (offerOpen
              ? `終了・消費者に開放中（あと ${formatCountdown(secondsUntilOfferEnd(lot, now))}）`
              : "終了")}
          {status === "sold" &&
            (lot.buyer_kind === "consumer"
              ? "売約済み・消費者が購入"
              : "売約済み")}
        </span>
      </p>

      <div className="flex gap-2">
        {status === "active" && onBuy && (
          <Button
            variant="shu"
            size="lg"
            className="h-12 flex-1 text-lg font-bold tracking-widest"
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
          className={cn(
            "h-12 gap-1.5 text-base",
            status === "active" && onBuy ? "px-4" : "flex-1",
          )}
          aria-expanded={showQr}
          aria-label={`${lot.species}の QR を${showQr ? "閉じる" : "出す"}`}
          onClick={() => setShowQr((v) => !v)}
        >
          <QrCode aria-hidden />
          {showQr ? "QR を閉じる" : "QR を出す"}
        </Button>
      </div>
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
  region = DEFAULT_REGION,
}: Props) {
  const [tab, setTab] = useState<Tab>("active");
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<LotSort>("standard");
  const busy = useRef(false); // state の反映を待たずに二重送信を止める
  // 読み込み済みの一覧を画面の中で絞る。タブの件数も絞ったあとの数
  const filtered = lots.filter((lot) => matchesQuery(lot, query));
  const groups = groupLots(filtered, now);
  const shown = sortLots(groups[tab], sort, now);
  const searching = query.trim() !== "";

  // 購入後は、買ったカードが「終了」タブへ移る。結果はタブの外（上）に出す
  async function handleBuy(lot: Lot) {
    if (!onBuy || busy.current) return;
    busy.current = true;
    setBuying(true);
    setNotice(null);
    try {
      setNotice(noticeOf(lot, await onBuy(lot), region));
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
      <div role="search" className="flex flex-col gap-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="出品を検索"
            placeholder="魚種・産地・締め方・出品者など"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-11 bg-card pl-9 text-base"
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <p
            aria-live="polite"
            className="min-w-0 whitespace-nowrap text-muted-foreground tabular-nums"
          >
            {searching && `該当 ${filtered.length} 件`}
          </p>
          <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-muted-foreground">
            並べ替え
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as LotSort)}
              className="h-9 rounded-lg border border-input bg-card px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {LOT_SORTS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div
        role="tablist"
        aria-label="ロットの状態"
        className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1"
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
              "h-11 rounded-lg text-base font-medium tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === key
                ? "bg-card font-bold text-primary shadow-sm"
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
      {/* 読み上げが効くよう、結果の領域は常に描画し、中身だけ差し替える */}
      <div role="status" aria-live="polite">
        {notice && (
          <p
            className={cn(
              "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-base font-medium",
              notice.tone === "ok"
                ? "border-primary/20 bg-ai-soft text-primary"
                : "border-destructive/30 bg-destructive/5 text-destructive",
            )}
          >
            {notice.tone === "ok" ? (
              <CircleCheck className="size-5 shrink-0" aria-hidden />
            ) : (
              <CircleAlert className="size-5 shrink-0" aria-hidden />
            )}
            <span>{notice.text}</span>
          </p>
        )}
      </div>
      <div role="tabpanel" id="lots-panel" aria-labelledby={`lots-tab-${tab}`}>
        {shown.length === 0 ? (
          <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            {loading
              ? "読み込み中…"
              : searching
                ? "条件に合う出品はありません"
                : "いまはありません"}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((lot) => (
              <LotCard
                key={lot.id}
                lot={lot}
                now={now}
                buying={buying}
                region={region}
                onBuy={onBuy ? () => void handleBuy(lot) : undefined}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
