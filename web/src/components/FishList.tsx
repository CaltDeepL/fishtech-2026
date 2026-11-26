import { useCallback, useEffect, useState } from "react";
import { ChevronRight, MapPin } from "lucide-react";
import { ConsumerShell } from "@/components/ConsumerShell";
import { Button } from "@/components/ui/button";
import type { FishInfo } from "@/lib/auction";
import { formatDateTime } from "@/lib/format";
import { fetchFishList } from "@/lib/lots";
import { lotUrl } from "@/lib/route";
import { supabase } from "@/lib/supabase";

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; lots: FishInfo[] };

// 消費者版の入口。出品された魚の一覧（魚の情報だけ。値段・購入者・購入の状態は取らない）
export function FishList() {
  const client = supabase;
  const [load, setLoad] = useState<Load>(
    client
      ? { state: "loading" }
      : { state: "error", error: "接続先が未設定です" },
  );

  const reload = useCallback(async () => {
    if (!client) return;
    const result = await fetchFishList(client);
    setLoad(
      result.error
        ? { state: "error", error: result.error }
        : { state: "ready", lots: result.lots },
    );
  }, [client]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <ConsumerShell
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
        {load.state === "ready" && load.lots.length === 0 && (
          <p className="rounded-2xl border bg-card py-10 text-center text-sm text-muted-foreground shadow-sm">
            いまは出品された魚がありません
          </p>
        )}
        {load.state === "ready" && load.lots.length > 0 && (
          <ul className="flex flex-col gap-3">
            {load.lots.map((lot) => (
              <li key={lot.id}>
                <a
                  href={lotUrl(window.location.origin, lot.id)}
                  className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-xl font-bold">{lot.species}</span>
                    <span className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">
                        {lot.origin}・{lot.method}・水揚げ{" "}
                        {formatDateTime(lot.landed_at)}
                      </span>
                    </span>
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
      </section>
    </ConsumerShell>
  );
}
