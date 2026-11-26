import { useCallback, useEffect, useRef, useState } from "react";
import { AskPanel } from "@/components/AskPanel";
import { Button } from "@/components/ui/button";
import type { FishInfo } from "@/lib/auction";
import { getDeviceId, hasWanted, markWanted } from "@/lib/device";
import { formatDateTime } from "@/lib/format";
import { addWant, fetchLot } from "@/lib/lots";
import { supabase } from "@/lib/supabase";

type Props = {
  lotId: string | null; // QR の URL（?lot=）から取った id。uuid でなければ null
};

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "notFound" }
  | { state: "ready"; lot: FishInfo };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-6 p-4">
      {children}
    </main>
  );
}

// 消費者版。魚の情報と「食べたい」だけ。購入・値段・購入者は出さない（業者版の部品も使わない）
export function FishPage({ lotId }: Props) {
  // import した値はコールバックの中で null の絞り込みが効かないので、ローカルの const に取る
  const client = supabase;
  const [load, setLoad] = useState<Load>(
    lotId && client ? { state: "loading" } : { state: "notFound" },
  );
  const [wanted, setWanted] = useState(() =>
    lotId ? hasWanted(lotId) : false,
  );
  const [sending, setSending] = useState(false);
  const [wantError, setWantError] = useState<string | null>(null);
  const busy = useRef(false); // state の反映を待たずに二重送信を止める

  const reload = useCallback(async () => {
    if (!lotId || !client) return;
    const result = await fetchLot(client, lotId);
    if (result.error) setLoad({ state: "error", error: result.error });
    else if (result.lot) setLoad({ state: "ready", lot: result.lot });
    else setLoad({ state: "notFound" });
  }, [client, lotId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function handleWant() {
    if (!lotId || !client || wanted || busy.current) return;
    busy.current = true;
    setSending(true);
    setWantError(null);
    try {
      const result = await addWant(client, lotId, getDeviceId());
      if (result.status === "error") {
        setWantError(result.error); // 済みにはしない。押し直せる
        return;
      }
      markWanted(lotId);
      setWanted(true);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  if (!client) {
    return (
      <Shell>
        <p role="alert" className="text-sm text-destructive">
          接続先が未設定です
        </p>
      </Shell>
    );
  }
  if (load.state === "loading") {
    return (
      <Shell>
        <p className="py-6 text-center text-sm text-muted-foreground">
          読み込み中…
        </p>
      </Shell>
    );
  }
  if (load.state === "error") {
    return (
      <Shell>
        <p role="alert" className="text-sm text-destructive">
          {load.error}
        </p>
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
      </Shell>
    );
  }
  if (load.state === "notFound") {
    return (
      <Shell>
        <p className="py-6 text-center text-base">魚が見つかりません</p>
      </Shell>
    );
  }

  const { lot } = load;
  const rows: [string, string][] = [
    ["産地", lot.origin],
    ["締め方", lot.method],
    ["水揚げ", formatDateTime(lot.landed_at)],
    ["出品者", lot.seller],
  ];
  return (
    <Shell>
      <h1 className="text-3xl font-bold">{lot.species}</h1>
      <dl className="flex flex-col gap-3 rounded-xl border p-4">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-4"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-base font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {lot.description && (
        <p className="whitespace-pre-line text-base">{lot.description}</p>
      )}
      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          className="h-12 w-full text-base"
          disabled={wanted || sending}
          onClick={() => void handleWant()}
        >
          {wanted ? "食べたい済み" : "食べたい"}
        </Button>
        {/* 読み上げが効くよう、結果の領域は常に描画し、中身だけ差し替える */}
        <div role="status" aria-live="polite">
          {wanted && (
            <p className="text-base font-medium">「食べたい」を記録しました</p>
          )}
        </div>
        {wantError && (
          <p role="alert" className="text-sm text-destructive">
            {wantError}
          </p>
        )}
      </div>
      <AskPanel audience="consumer" lotId={lot.id} />
    </Shell>
  );
}
