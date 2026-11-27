import { useCallback, useEffect, useRef, useState } from "react";
import { AskPanel } from "@/components/AskPanel";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { Heart, MapPin } from "lucide-react";
import { ConsumerOffer } from "@/components/ConsumerOffer";
import { ConsumerShell } from "@/components/ConsumerShell";
import { FreshnessBadges } from "@/components/FreshnessBadges";
import { LotPhoto } from "@/components/LotPhoto";
import { SellerProfile } from "@/components/SellerProfile";
import type { FishOffer } from "@/lib/auction";
import { getDeviceId, hasWanted, markWanted } from "@/lib/device";
import { badgesFor, brandBadges } from "@/lib/badges";
import { formatElapsed } from "@/lib/elapsed";
import { formatDateTime, kg } from "@/lib/format";
import { isPhotoUrl } from "@/lib/photo";
import { addWant, fetchLot } from "@/lib/lots";
import { subscribeLotChanges } from "@/lib/realtime";
import { supabase } from "@/lib/supabase";
import { useNow } from "@/lib/useNow";
import { WANT_REASONS, type WantReason } from "@/lib/wantReason";

type Props = {
  lotId: string | null; // QR の URL（?lot=）から取った id。uuid でなければ null
};

type Load =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "notFound" }
  | { state: "ready"; lot: FishOffer };

// 消費者版。魚の情報と「食べたい」。値段と「買う」は、競りが終わって売れ残ったあとの 30 分だけ出す（#49。ConsumerOffer）。
// 競りのあいだは出さない。購入者は出さない（業者版の部品も使わない）
export function FishPage({ lotId }: Props) {
  // import した値はコールバックの中で null の絞り込みが効かないので、ローカルの const に取る
  const client = supabase;
  const now = useNow(); // 売れ残りを買える 30 分の、開始・終了・残り時間を画面が切り替えるための時計
  const [load, setLoad] = useState<Load>(
    lotId && client ? { state: "loading" } : { state: "notFound" },
  );
  const [wanted, setWanted] = useState(() =>
    lotId ? hasWanted(lotId) : false,
  );
  const [sending, setSending] = useState(false);
  const [wantError, setWantError] = useState<string | null>(null);
  const [reason, setReason] = useState<WantReason | null>(null); // 理由のスタンプ（#50）。選ばなくてもよい
  const busy = useRef(false); // state の反映を待たずに二重送信を止める

  // 取り直しは、初回・購読の成立・合図・購入のあとと重なる。後から始めた取得があれば、古い応答は捨てる。
  // 取り直しに失敗しても、すでに出ている魚（「購入しました」の表示を含む）は消さない
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!lotId || !client) return;
    const id = ++latest.current;
    const result = await fetchLot(client, lotId);
    if (id !== latest.current) return;
    setLoad((prev) =>
      result.error
        ? prev.state === "ready"
          ? prev
          : { state: "error", error: result.error }
        : result.lot
          ? { state: "ready", lot: result.lot }
          : { state: "notFound" },
    );
  }, [client, lotId]);

  // ほかの人が小分けを買ったら、取り直して残り n / m を減らす（#66）。購読が成立したときも取り直される
  useEffect(() => {
    void reload();
    if (!client || !lotId) return;
    return subscribeLotChanges(client, () => void reload());
  }, [client, lotId, reload]);

  async function handleWant() {
    if (!lotId || !client || wanted || busy.current) return;
    busy.current = true;
    setSending(true);
    setWantError(null);
    try {
      const result = await addWant(
        client,
        lotId,
        getDeviceId(),
        reason ?? undefined,
      );
      if (result.status === "error") {
        setWantError(result.error); // 済みにはしない。押し直せる
        return;
      }
      // already（この端末が前に押していた）のときは、今回選んだ理由は保存されない（DB は update を許さない）
      markWanted(lotId);
      setWanted(true);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  if (!client) {
    return (
      <ConsumerShell backToList>
        <p role="alert" className="text-sm text-destructive">
          接続先が未設定です
        </p>
      </ConsumerShell>
    );
  }
  if (load.state === "loading") {
    return (
      <ConsumerShell backToList>
        <p className="py-6 text-center text-sm text-muted-foreground">
          読み込み中…
        </p>
      </ConsumerShell>
    );
  }
  if (load.state === "error") {
    return (
      <ConsumerShell backToList>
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
      </ConsumerShell>
    );
  }
  if (load.state === "notFound") {
    return (
      <ConsumerShell backToList>
        <p className="py-6 text-center text-base">魚が見つかりません</p>
      </ConsumerShell>
    );
  }

  const { lot } = load;
  const hasPhoto = isPhotoUrl(lot.photo_url, import.meta.env.VITE_SUPABASE_URL);
  // 3 つ目は値の下に添える小さな文（水揚げからの経過時間。時計が進むと変わる）
  const rows: [string, string, string?][] = [
    ["産地", lot.origin],
    ["締め方", lot.method],
    ["水揚げ", formatDateTime(lot.landed_at), formatElapsed(lot.landed_at, now)],
    ["量", kg(lot.amount_kg)],
    ["出品者", lot.seller],
  ];
  // ブランド（出品者の申告）を先頭に。旬・人気・めずらしいの判定には混ぜない
  const badges = [
    ...brandBadges(lot.brand),
    ...badgesFor({ species: lot.species, wantsCount: lot.wants_count }, now),
  ];
  return (
    <ConsumerShell
      backToList
      hero={
        <div className="flex flex-col gap-1">
          <h1 className="text-4xl font-bold tracking-wide">{lot.species}</h1>
          <p className="flex items-center gap-1 text-sm text-primary-foreground/80">
            <MapPin className="size-4" aria-hidden />
            <span>{lot.origin}から</span>
          </p>
        </div>
      }
    >
      {/* 写真があれば、ヒーローの下に重ねて出す（無いときは、項目の札を重ねる） */}
      <LotPhoto
        url={lot.photo_url}
        alt={lot.species}
        className="-mt-10 aspect-[4/3] w-full rounded-2xl shadow-sm"
      />
      {/* 市場の札のように、項目ごとに区切って並べる */}
      <dl
        className={cn(
          "grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-sm",
          !hasPhoto && "-mt-10",
        )}
      >
        {rows.map(([label, value, sub]) => (
          <div
            key={label}
            className={cn(
              "flex flex-col gap-1 bg-card p-3",
              label === "出品者" && "col-span-2", // 札が 5 つで奇数のため、最後を 2 列幅にして余りのマスを出さない
            )}
          >
            <dt className="text-xs font-bold text-muted-foreground">{label}</dt>
            <dd className="text-base font-bold break-words">{value}</dd>
            {sub && (
              <dd className="text-xs text-muted-foreground tabular-nums">
                {sub}
              </dd>
            )}
          </div>
        ))}
      </dl>
      <FreshnessBadges badges={badges} detail />
      {lot.description && (
        <section className="flex flex-col gap-2 rounded-2xl border-l-4 border-shu bg-card p-4 shadow-xs">
          <h2 className="text-xs font-bold text-muted-foreground">
            出品者より
          </h2>
          <p className="text-base leading-relaxed whitespace-pre-line">
            {lot.description}
          </p>
        </section>
      )}
      <SellerProfile seller={lot.seller} profile={lot} />
      <ConsumerOffer
        lot={lot}
        now={now}
        client={client}
        onSettled={() => void reload()}
      />
      <div className="flex flex-col gap-3">
        {/* 業者が仕入れと値付けに使う。選ばなくても押せる。押したあとは変えられない（DB は update を許さない） */}
        <div
          role="group"
          aria-label="どう食べたい？（選ばなくても押せます）"
          className="flex flex-col gap-2"
        >
          <p className="text-sm text-muted-foreground" aria-hidden>
            どう食べたい？（選ばなくても OK）
          </p>
          <div className="flex flex-wrap gap-2">
            {WANT_REASONS.map(({ code, label }) => {
              const on = reason === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={on}
                  disabled={wanted || sending}
                  onClick={() => setReason(on ? null : code)}
                  className={cn(
                    "h-11 min-w-[4.5rem] rounded-full border px-4 text-base font-bold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
                    on
                      ? "border-shu bg-shu text-white"
                      : "border-input bg-card text-foreground",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <Button
          variant={wanted ? "outline" : "shu"}
          size="lg"
          className="h-14 w-full gap-2 rounded-full text-lg font-bold"
          disabled={wanted || sending}
          onClick={() => void handleWant()}
        >
          <Heart
            className={wanted ? "size-5 fill-shu text-shu" : "size-5"}
            aria-hidden
          />
          {wanted ? "食べたい済み" : "食べたい"}
        </Button>
        {/* 読み上げが効くよう、結果の領域は常に描画し、中身だけ差し替える */}
        <div role="status" aria-live="polite">
          {wanted && (
            <p className="text-center text-base font-medium text-primary">
              「食べたい」を記録しました
            </p>
          )}
        </div>
        {wantError && (
          <p role="alert" className="text-sm text-destructive">
            {wantError}
          </p>
        )}
      </div>
      <AskPanel audience="consumer" lotId={lot.id} />
    </ConsumerShell>
  );
}
