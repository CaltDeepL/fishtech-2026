import { useCallback, useEffect, useRef, useState } from "react";
import { LotForm } from "@/components/LotForm";
import { LotList } from "@/components/LotList";
import { Button } from "@/components/ui/button";
import type { Lot } from "@/lib/auction";
import { fetchLots, insertLot } from "@/lib/lots";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";

function App() {
  // import した値はコールバックの中で null の絞り込みが効かないので、ローカルの const に取る
  const client = supabase;
  const now = useNow();
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(client !== null);
  const [loadError, setLoadError] = useState<string | null>(null);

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

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-6 p-4">
      <h1 className="text-2xl font-bold">FishTech 競り下げ</h1>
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
          <LotList lots={lots} now={now} loading={loading} error={loadError} />
        </section>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">出品する</h2>
        {client ? (
          <LotForm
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
