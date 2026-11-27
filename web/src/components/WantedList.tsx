import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin, ShoppingBag, Truck } from "lucide-react";
import { LotPhoto } from "@/components/LotPhoto";
import { Group } from "@/components/SettingsParts";
import {
  consumerOffer,
  formatCountdown,
  secondsUntilOfferEnd,
  type WantedFish,
} from "@/lib/auction";
import { loadWanted } from "@/lib/device";
import { fetchWantedFish } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";
import { deliveryNote } from "@/lib/wanted";
import { lotUrl } from "@/lib/route";
import { cn } from "cn";

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; lots: WantedFish[] };

// 消費者版の設定画面に出す、「食べたい」を押した魚（この端末の分。#48）。
// 水揚げした港（origin）と、売れたら「〇〇の△△に届きます」。値段は出さない。
// 売れ残って終了したあとの 30 分は、「いま買える・あと mm:ss」を出す（#49。FishList の印と同じ）。
// 時計（useNow）は、この欄の中だけで持つ（設定画面全体を毎秒描き直さないため）。
// 押した魚が無ければ、見出しと案内だけを出し、取得も購読もしない。業者の購入は、変更の合図（realtime）で取り直して反映する。
// 魚の情報は、買える時間が終わって 7 日たつと消える（ADR 0008）ので、その案内を付ける
const WANTED_TITLE = "「食べたい」を押した魚";

export function WantedList() {
  const client = supabase;
  const now = useNow();
  const [ids] = useState(loadWanted); // 開いた時点の記録。「食べたい」は魚のページで押すので、ここでは増えない
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const latest = useRef(0);

  // 取り直しに失敗しても、すでに出ている一覧は消さない
  const reload = useCallback(async () => {
    if (!client || ids.length === 0) return;
    const id = ++latest.current;
    const result = await fetchWantedFish(client, ids);
    if (id !== latest.current) return; // 後から始めた取得があれば、古い応答は捨てる
    setLoad((prev) =>
      result.error
        ? prev.state === "ready"
          ? prev
          : { state: "error", error: result.error }
        : { state: "ready", lots: result.lots },
    );
  }, [client, ids]);

  useEffect(() => {
    if (!client || ids.length === 0) return;
    void reload();
    return subscribeLotChanges(client, () => void reload());
  }, [client, ids, reload]);

  if (!client || ids.length === 0) {
    return (
      <Group title={WANTED_TITLE}>
        <p className="text-sm text-muted-foreground">
          「食べたい」を押した魚が、ここに出ます
        </p>
        <RetentionNote />
      </Group>
    );
  }
  return (
    <Group title={WANTED_TITLE}>
      {load.state === "loading" && (
        <p className="text-sm text-muted-foreground">読み込み中…</p>
      )}
      {load.state === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {load.error}
        </p>
      )}
      {load.state === "ready" && load.lots.length === 0 && (
        <p className="text-sm text-muted-foreground">
          押した魚は、もう見つかりません
        </p>
      )}
      {load.state === "ready" && load.lots.length > 0 && (
        <ul className="flex flex-col gap-2">
          {load.lots.map((fish) => (
            <WantedRow key={fish.id} fish={fish} now={now} />
          ))}
        </ul>
      )}
      <RetentionNote />
    </Group>
  );
}

function RetentionNote() {
  return (
    <p className="text-xs text-muted-foreground">
      魚の情報は、買える時間が終わって 7 日たつと消えます
    </p>
  );
}

function WantedRow({ fish, now }: { fish: WantedFish; now: Date }) {
  const note = deliveryNote(fish, now);
  return (
    <li>
      <a
        href={lotUrl(window.location.origin, fish.id)}
        className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <LotPhoto
          url={fish.photo_url}
          alt={fish.species}
          className="size-14 shrink-0 rounded-lg"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base font-bold">{fish.species}</span>
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">水揚げ：{fish.origin}</span>
          </span>
          <span
            className={cn(
              "flex items-center gap-1 text-sm",
              note.sold ? "font-bold text-primary" : "text-muted-foreground",
            )}
          >
            <Truck className="size-3.5 shrink-0" aria-hidden />
            <span>{note.text}</span>
          </span>
          {consumerOffer(fish, now) === "open" && (
            <span className="flex w-fit items-center gap-1 rounded-lg bg-shu/10 px-2 py-0.5 text-xs font-bold text-shu tabular-nums">
              <ShoppingBag className="size-3.5" aria-hidden />
              いま買える・あと{" "}
              {formatCountdown(secondsUntilOfferEnd(fish, now))}
            </span>
          )}
        </div>
      </a>
    </li>
  );
}
