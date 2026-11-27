import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "cn";
import {
  Fish,
  Gavel,
  MessageCircleQuestionMark,
  PackagePlus,
  RefreshCw,
  Settings,
  Store,
  type LucideIcon,
} from "lucide-react";
import { AskPanel } from "@/components/AskPanel";
import { DemoNotice } from "@/components/DemoNotice";
import { LotForm } from "@/components/LotForm";
import { LotList } from "@/components/LotList";
import { TodaySummary } from "@/components/TodaySummary";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Lot } from "@/lib/auction";
import {
  loadBuyer,
  loadRegion,
  saveBuyer,
  saveRegion,
  validateBuyer,
} from "@/lib/buyer";
import { BUSINESS_SETTINGS_PATH } from "@/lib/route";
import { REGIONS, isRegion } from "@/lib/shipping";
import {
  buyLot,
  fetchLots,
  insertLot,
  uploadPhoto,
  type BuyResult,
} from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";

type View = "auction" | "list" | "ask";

const VIEWS: { key: View; label: string; icon: LucideIcon }[] = [
  { key: "auction", label: "競り", icon: Gavel },
  { key: "list", label: "出品", icon: PackagePlus },
  { key: "ask", label: "質問", icon: MessageCircleQuestionMark },
];

function App() {
  // import した値はコールバックの中で null の絞り込みが効かないので、ローカルの const に取る
  const client = supabase;
  const now = useNow();
  const [lots, setLots] = useState<Lot[]>([]);
  const [loading, setLoading] = useState(client !== null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [buyer, setBuyer] = useState(loadBuyer);
  const [region, setRegion] = useState(loadRegion);
  const buyerInput = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<View>("auction");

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
    const result = await buyLot(
      client,
      lot,
      checked.buyer,
      new Date(),
      region,
    );
    void reload(); // 買えた・売り切れ・時間外・通信失敗のどれでも、一覧を取り直す
    return result;
  }

  return (
    <div className="min-h-svh bg-background">
      <DemoNotice audience="business" />
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-md">
        <div className="mx-auto flex h-14 max-w-md items-center gap-2 px-4">
          <span className="grid size-8 place-items-center rounded-md bg-shu text-shu-foreground">
            <Fish className="size-5" aria-hidden />
          </span>
          <h1 className="min-w-0 truncate text-lg font-bold tracking-wide">
            FishTech 競り下げ
          </h1>
          <span className="shrink-0 rounded-sm border border-primary-foreground/40 px-1.5 text-xs">
            業者版
          </span>
          <div className="ml-auto flex items-center">
            <a
              href={BUSINESS_SETTINGS_PATH}
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "size-10 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground",
              )}
            >
              <Settings className="size-5" aria-hidden />
              <span className="sr-only">設定</span>
            </a>
            {client && (
              <Button
                variant="ghost"
                className="h-10 gap-1.5 px-3 text-sm text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                onClick={() => void reload()}
              >
                <RefreshCw aria-hidden />
                更新
              </Button>
            )}
          </div>
        </div>
      </header>

      {client ? (
        <>
          {/* 3 つの画面は消さずに隠す。出品の入力途中で「競り」を見に行っても、入力が残る */}
          <main className="mx-auto max-w-md px-4 pt-4 pb-28">
            <section
              aria-label="競り"
              hidden={view !== "auction"}
              className="flex flex-col gap-4"
            >
              <TodaySummary lots={lots} now={now} />
              <div className="flex flex-col gap-1.5 rounded-xl border bg-card p-3 shadow-xs">
                <Label htmlFor="buyer" className="gap-1.5">
                  <Store className="size-4 text-primary" aria-hidden />
                  屋号・店名（購入者として記録します）
                </Label>
                <Input
                  id="buyer"
                  ref={buyerInput}
                  value={buyer}
                  onChange={(e) => setBuyer(e.target.value)}
                  className="h-11 bg-background text-base"
                  autoComplete="organization"
                />
                <Label htmlFor="region" className="mt-1.5">
                  届け先の地域（送料の目安と、買ったときの届け先に使います）
                </Label>
                <select
                  id="region"
                  value={region}
                  onChange={(e) => {
                    if (!isRegion(e.target.value)) return;
                    setRegion(e.target.value);
                    saveRegion(e.target.value);
                  }}
                  className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r === "関東" ? "関東（豊洲）" : r}
                    </option>
                  ))}
                </select>
              </div>
              <h2 className="sr-only">出品中</h2>
              <LotList
                lots={lots}
                now={now}
                loading={loading}
                error={loadError}
                onBuy={handleBuy}
                region={region}
              />
            </section>
            <section
              aria-label="出品"
              hidden={view !== "list"}
              className="flex flex-col gap-4"
            >
              <h2 className="text-xl font-bold">出品する</h2>
              <LotForm
                lots={lots}
                boardNow={now}
                onUploadPhoto={(blob) => uploadPhoto(client, blob)}
                onSubmit={async (row) => {
                  const result = await insertLot(client, row);
                  if (!result.error) void reload(); // 出品できたら一覧を取り直す
                  return result;
                }}
              />
            </section>
            <section aria-label="質問" hidden={view !== "ask"}>
              <AskPanel audience="buyer" />
            </section>
          </main>

          <nav
            aria-label="画面の切り替え"
            className="fixed inset-x-0 bottom-0 z-20 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
          >
            <div className="mx-auto grid h-16 max-w-md grid-cols-3">
              {VIEWS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-current={view === key ? "page" : undefined}
                  onClick={() => {
                    setView(key);
                    document.documentElement.scrollTop = 0; // 切り替えた画面は上から見せる
                  }}
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-0.5 text-xs font-medium outline-none focus-visible:bg-muted",
                    view === key ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {view === key && (
                    <span
                      aria-hidden
                      className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-shu"
                    />
                  )}
                  <Icon className="size-6" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </nav>
        </>
      ) : (
        <main className="mx-auto max-w-md p-4">
          <p role="alert" className="text-sm text-destructive">
            接続先が未設定です（VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY
            を設定してください）
          </p>
        </main>
      )}
    </div>
  );
}

export default App;
