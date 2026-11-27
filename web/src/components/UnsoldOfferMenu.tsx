import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDown, MapPin, ShoppingBag } from "lucide-react";
import { LotPhoto } from "@/components/LotPhoto";
import {
  consumerOffer,
  formatCountdown,
  portionKg,
  remainingPortions,
  secondsUntilOfferEnd,
  type FishCard,
} from "@/lib/auction";
import { grams } from "@/lib/format";
import { lotUrl } from "@/lib/route";

// 売れ残って、いま消費者が買える魚（競りの終了後 30 分のあいだ。ADR 0005）だけを、プルダウンで開いて見られるようにする。
// 閉じた状態が既定で、一覧の画面を取らない。買える魚が 0 件なら何も出さない。
// 検索・並べ替えの影響は受けず、読み込み済みの全件から作る。値段は出さない（魚のページで見せる）。
// 窓が閉じた魚・売れた魚は、時計（now）が進むと自然に消える
export function UnsoldOfferMenu({
  lots,
  now,
}: {
  lots: FishCard[];
  now: Date;
}) {
  const open = lots
    .filter((lot) => consumerOffer(lot, now) === "open")
    .sort((a, b) => secondsUntilOfferEnd(a, now) - secondsUntilOfferEnd(b, now)); // 終わりが近い順
  if (open.length === 0) return null;
  return (
    <Collapsible.Root className="rounded-2xl border border-shu/40 bg-card shadow-sm">
      <Collapsible.Trigger className="group flex w-full items-center gap-2 rounded-2xl p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <ShoppingBag className="size-4 shrink-0 text-shu" aria-hidden />
        <span className="flex-1 text-base font-bold">
          売れ残りで買える魚
        </span>
        <span className="rounded-lg bg-shu/10 px-2 py-0.5 text-xs font-bold text-shu tabular-nums">
          {open.length} 件
        </span>
        <ChevronDown
          className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
          aria-hidden
        />
      </Collapsible.Trigger>
      <Collapsible.Panel>
        <ul className="flex flex-col gap-2 px-4 pb-4">
          {open.map((lot) => (
            <li key={lot.id}>
              <a
                href={lotUrl(window.location.origin, lot.id)}
                className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <LotPhoto
                  url={lot.photo_url}
                  alt={lot.species}
                  className="size-12 shrink-0 rounded-lg"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-base font-bold">{lot.species}</span>
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{lot.origin}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
                    <span className="font-bold text-shu">
                      あと {formatCountdown(secondsUntilOfferEnd(lot, now))}
                    </span>
                    {lot.portions > 1 && (
                      <>
                        <span>
                          1 つ {grams(portionKg(lot.amount_kg, lot.portions))}
                        </span>
                        <span>
                          残り {remainingPortions(lot.lot_portions)} /{" "}
                          {lot.portions}
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
