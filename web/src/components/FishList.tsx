import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, Heart, MapPin, Search, ShoppingBag } from "lucide-react";
import { ConsumerShell } from "@/components/ConsumerShell";
import { FreshnessBadges } from "@/components/FreshnessBadges";
import { LotPhoto } from "@/components/LotPhoto";
import { SellerBadge } from "@/components/SellerBadge";
import { UnsoldOfferMenu } from "@/components/UnsoldOfferMenu";
import { WantedList } from "@/components/WantedList";
import { Button } from "@/components/ui/button";
import {
  consumerOffer,
  portionKg,
  remainingPortions,
  formatCountdown,
  secondsUntilOfferEnd,
  type FishCard,
} from "@/lib/auction";
import { Input } from "@/components/ui/input";
import { badgesFor, brandBadges } from "@/lib/badges";
import { formatElapsed } from "@/lib/elapsed";
import { formatDateTime, grams, kg } from "@/lib/format";
import { fetchFishCards } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import {
  FISH_SORTS,
  matchesQuery,
  sortFish,
  type FishSort,
} from "@/lib/search";
import { lotUrl } from "@/lib/route";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; lots: FishCard[] };

// 消費者版の入口。出品された魚の一覧（魚の情報と「食べたい」の件数だけ。値段・購入者は取らない）
// 検索と並べ替え（新しい順・人気順）は、読み込み済みの一覧を画面の中で行う。
// 競りが終わって売れ残った魚には、30 分のあいだ「いま買える」の印を出す（#49。値段は魚のページで見せる）
export function FishList() {
  const client = supabase;
  const [load, setLoad] = useState<Load>(
    client
      ? { state: "loading" }
      : { state: "error", error: "接続先が未設定です" },
  );

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<FishSort>("new");
  const now = useNow();

  // 取り直しは、初回・購読の成立・合図と重なる。後から始めた取得があれば、古い応答は捨てる。
  // 取り直しに失敗しても、すでに出ている一覧は消さない
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!client) return;
    const id = ++latest.current;
    const result = await fetchFishCards(client);
    if (id !== latest.current) return;
    setLoad((prev) =>
      result.error
        ? prev.state === "ready"
          ? prev
          : { state: "error", error: result.error }
        : { state: "ready", lots: result.lots },
    );
  }, [client]);

  // ほかの人が小分けを買ったら、取り直して残り n / m を減らす（#66）。購読が成立したときも取り直される
  useEffect(() => {
    void reload();
    if (!client) return;
    return subscribeLotChanges(client, () => void reload());
  }, [client, reload]);

  return (
    <ConsumerShell
      wide
      hero={
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-wide">今日の魚</h1>
          <p className="text-sm text-primary-foreground/80">
            気になる魚を開いて、「食べたい」を押してください
          </p>
        </div>
      }
    >
      <section aria-label="魚の一覧" className="-mt-10 flex flex-col gap-3">
        <WantedList now={now} />
        {load.state === "loading" && (
          <p className="rounded-2xl border bg-card py-10 text-center text-sm text-muted-foreground shadow-sm">
            読み込み中…
          </p>
        )}
        {load.state === "error" && (
          <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
            <p role="alert" className="text-sm text-destructive">
              {load.error}
            </p>
            {client && (
              <Button
                variant="outline"
                className="h-11 text-base"
                onClick={() => {
                  setLoad({ state: "loading" });
                  void reload();
                }}
              >
                もう一度試す
              </Button>
            )}
          </div>
        )}
        {load.state === "ready" && (
          <ReadyList
            lots={load.lots}
            now={now}
            query={query}
            onQuery={setQuery}
            sort={sort}
            onSort={setSort}
          />
        )}
      </section>
    </ConsumerShell>
  );
}

function ReadyList({
  lots,
  now,
  query,
  onQuery,
  sort,
  onSort,
}: {
  lots: FishCard[];
  now: Date;
  query: string;
  onQuery: (q: string) => void;
  sort: FishSort;
  onSort: (s: FishSort) => void;
}) {
  if (lots.length === 0) {
    return (
      <p className="rounded-2xl border bg-card py-10 text-center text-sm text-muted-foreground shadow-sm">
        いまは出品された魚がありません
      </p>
    );
  }
  const shown = sortFish(
    lots.filter((lot) => matchesQuery(lot, query)),
    sort,
  );
  const searching = query.trim() !== "";
  return (
    <>
      <UnsoldOfferMenu lots={lots} now={now} />
      <div
        role="search"
        className="flex flex-col gap-2 rounded-2xl border bg-card p-3 shadow-sm"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="魚を検索"
            placeholder="魚種・産地・締め方など"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="h-11 bg-background pl-9 text-base"
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <p
            aria-live="polite"
            className="min-w-0 whitespace-nowrap text-muted-foreground tabular-nums"
          >
            {searching && `該当 ${shown.length} 件`}
          </p>
          <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-muted-foreground">
            並べ替え
            <select
              value={sort}
              onChange={(e) => onSort(e.target.value as FishSort)}
              className="h-9 rounded-lg border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {FISH_SORTS.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
          条件に合う魚はありません
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((lot) => (
            <li key={lot.id} className="flex min-w-0">
              <a
                href={lotUrl(window.location.origin, lot.id)}
                className="flex w-full items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <LotPhoto
                  url={lot.photo_url}
                  alt={lot.species}
                  className="size-20 shrink-0 rounded-xl"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="text-xl font-bold">{lot.species}</span>
                      <span className="shrink-0 text-sm font-medium text-muted-foreground tabular-nums">
                        {kg(lot.amount_kg)}
                      </span>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums">
                      <Heart
                        className={
                          lot.wants_count > 0
                            ? "size-4 self-center fill-shu text-shu"
                            : "size-4 self-center text-muted-foreground"
                        }
                        aria-hidden
                      />
                      <span>食べたい {lot.wants_count}</span>
                    </span>
                  </div>
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">
                      {lot.origin}・{lot.method}・水揚げ{" "}
                      {formatDateTime(lot.landed_at)}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatElapsed(lot.landed_at, now)}
                  </span>
                  <FreshnessBadges
                    badges={[
                      ...brandBadges(lot.brand),
                      ...badgesFor(
                        { species: lot.species, wantsCount: lot.wants_count },
                        now,
                      ),
                    ]}
                  />
                  <SellerBadge seller={lot.seller} profile={lot} />
                  {consumerOffer(lot, now) === "open" && (
                    <>
                      <span className="flex w-fit items-center gap-1 rounded-lg bg-shu/10 px-2 py-0.5 text-xs font-bold text-shu tabular-nums">
                        <ShoppingBag className="size-3.5" aria-hidden />
                        いま買える・あと{" "}
                        {formatCountdown(secondsUntilOfferEnd(lot, now))}
                      </span>
                      {lot.portions > 1 && (
                        <span className="text-xs text-muted-foreground tabular-nums">
                          1 つ {grams(portionKg(lot.amount_kg, lot.portions))}
                          ・残り {remainingPortions(lot.lot_portions)} /{" "}
                          {lot.portions}
                        </span>
                      )}
                    </>
                  )}
                </div>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
