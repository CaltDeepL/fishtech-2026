import { useCallback, useEffect, useRef, useState } from "react";
import { AskPanel } from "@/components/AskPanel";
import { LotForm } from "@/components/LotForm";
import { LotList } from "@/components/LotList";
import { TodaySummary } from "@/components/TodaySummary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Lot } from "@/lib/auction";
import { loadBuyer, saveBuyer, validateBuyer } from "@/lib/buyer";
import { buyLot, fetchLots, insertLot, type BuyResult } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";

function App() {
  // import した値はコールバックの中で null の絞り込みが効かないので、ローカルの const に取る
  const client = supabase;
  const now = useNow();
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(client !== null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [buyer, setBuyer] = useState(loadBuyer);
  const buyerInput = useRef<HTMLInputElement>(null);

  // 失敗しても、すでに出ている一覧は消さない
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!client) return;
    const id = ++latest.current;
    const result = await fetchLots(client);
    if (id !== latest.current) return; // 後から始めた取得があれば、古い応答は捨てる
    if (result.error) {
      setLoadError(result.error);
    } else {
      setLots(result.lots);
      setLoadError(null);
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // ほかの端末の出品・購入・「食べたい」で、一覧を取り直す（#11）
  useEffect(() => {
    if (!client) return;
    return subscribeLotChanges(client, () => void reload());
  }, [client, reload]);

  async function handleBuy(lot: Lot): Promise<BuyResult> {
    if (!client) {
      return { status: "error", error: "接続先が未設定です" };
    }
    const checked = validateBuyer(buyer);
    if (!checked.ok) {
      buyerInput.current?.focus();
      return { status: "error", error: checked.error };
    }
    saveBuyer(checked.buyer);
    // 値段は、押した瞬間の時刻で決める（表示の now は最大 1 秒古い）
    const result = await buyLot(client, lot, checked.buyer, new Date());
    void reload(); // 買えた・売り切れ・時間外・通信失敗のどれでも、一覧を取り直す
    return result;
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-6 p-4">
      <h1 className="text-2xl font-bold">FishTech 競り下げ</h1>
      {client && <TodaySummary lots={lots} now={now} />}
      {client && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">出品中</h2>
            <Button
              variant="outline"
              className="h-11 px-4 text-base"
              onClick={() => void reload()}
            >
              更新
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="buyer">屋号・店名（購入者として記録します）</Label>
            <Input
              id="buyer"
              ref={buyerInput}
              value={buyer}
              onChange={(e) => setBuyer(e.target.value)}
              className="h-11 text-base"
              autoComplete="organization"
            />
          </div>
          <LotList
            lots={lots}
            now={now}
            loading={loading}
            error={loadError}
            onBuy={handleBuy}
          />
        </section>
      )}
      {client && <AskPanel audience="buyer" />}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">出品する</h2>
        {client ? (
          <LotForm
            lots={lots}
            boardNow={now}
            onSubmit={async (row) => {
              const result = await insertLot(client, row);
              if (!result.error) void reload(); // 出品できたら一覧を取り直す
              return result;
            }}
          />
        ) : (
          <p role="alert" className="text-sm text-destructive">
            接続先が未設定です（VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY
            を設定してください）
          </p>
        )}
      </section>
    </main>
  );
}

export default App;
