import { useRef, useState } from "react";
import { CircleAlert, CircleCheck, ShoppingBag } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { SettingsSummary } from "@/components/SettingsSummary";
import {
  consumerOffer,
  formatCountdown,
  portionKg,
  portionPrice,
  remainingPortions,
  secondsUntilOfferEnd,
  type FishOffer,
} from "@/lib/auction";

import {
  loadConsumerName,
  loadRegion,
  validateConsumerName,
} from "@/lib/buyer";
import { grams, kg, pricePer100g, yen } from "@/lib/format";

import { buyPortion, type BuyResult } from "@/lib/lots";
import { CONSUMER_SETTINGS_PATH } from "@/lib/route";
import {
  buyerFee,
  regionLabel,
  shippingLabel,
  type Region,
} from "@/lib/shipping";
import { cn } from "cn";

type Props = {
  lot: FishOffer;
  now: Date; // 画面全体で 1 つの時計（useNow）。テストでは固定する
  client: SupabaseClient;
  onSettled: () => void; // 売り切れ・受付時間外が分かったとき、魚を取り直してもらう
};

type Notice = { tone: "ok" | "ng"; text: string };

// 買う小分け count 個ぶんの量で数える送料の目安の対象（#66。送料は箱の大きさ＝量で決まる。まとめ買いは合計の量。ADR 0007）
function portionTarget(lot: FishOffer, count: number) {
  return {
    shipping_payer: lot.shipping_payer,
    amount_kg: portionKg(lot.amount_kg, lot.portions) * count,
  };
}

// requested は、買おうとした個数。買えた数（result.count）がそれより少なければ、一部が先に買われている
function noticeOf(
  lot: FishOffer,
  result: BuyResult,
  region: Region,
  requested: number,
): Notice | null {
  const divided = lot.portions > 1;
  switch (result.status) {
    case "bought": {
      // 購入者負担なら、送料の目安も添える（送料は記録しない。#44 の範囲外）
      const fee = buyerFee(portionTarget(lot, result.count), region);
      const total = result.price * result.count;
      const partial = result.count < requested;
      return {
        tone: "ok",
        text:
          `${lot.species}を ` +
          (divided
            ? `${partial ? `${requested} つのうち ` : ""}${result.count} つ（${grams(portionKg(lot.amount_kg, lot.portions) * result.count)}）`
            : "") +
          `${result.count > 1 ? "合計 " : ""}${yen(total)} で購入しました` +
          (fee === null ? "" : `（別に送料 ${yen(fee)} の目安）`) +
          (partial ? `。残りの ${requested - result.count} つは先に買われました` : ""),
      };
    }
    case "sold_out":
      return {
        tone: "ng",
        text: divided
          ? requested > 1
            ? `${lot.species}の選んだ小分けは、先に買われました。残りを取り直しました`
            : `${lot.species}のその 1 つは、先に買われました。残りを取り直しました`
          : `${lot.species}は売り切れです`,
      };
    case "closed":
      return { tone: "ng", text: `${lot.species}は受付時間外です` };
    case "error":
      return { tone: "ng", text: result.error };
  }
}

// 消費者版の魚のページの、売れ残りを買う部分（#49）。
// 競りが終わって売れ残ったあと 30 分のあいだだけ、値段と「買う」を出す。競り中・待機中は何も出さない（値段を見せない）。
// 売れ残りは小分け（1〜10。#66、ADR 0007）にして、先着で、1 人で何個でもまとめて買える。1 つの値段は ceil(下限価格 ÷ 分ける数)。
// 個数を選んで押すと、売れていない小分けのうち番号が小さいほうから、その個数を 1 回の更新で買う。送料は目安を出すだけで、請求も決済もしない
export function ConsumerOffer({ lot, now, client, onSettled }: Props) {
  const offer = consumerOffer(lot, now);
  // 買うときの名前と届け先は、設定画面で決める（#72）。ここは読むだけ
  // （設定画面へはリンクで移るので、戻ってきたときは読み直される）
  const [name] = useState(loadConsumerName);
  const [region] = useState(loadRegion);
  const [buying, setBuying] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [bought, setBought] = useState(false); // この端末で買えた。以降は結果だけ出す
  const [wanted, setWanted] = useState(1); // まとめ買いで選んだ個数（残りより多いときは、画面では残りまでに丸める）
  const busy = useRef(false); // state の反映を待たずに二重送信を止める
  const remaining = remainingPortions(lot.lot_portions);
  const qty = Math.min(Math.max(wanted, 1), Math.max(remaining, 1)); // 買う個数（1〜残り）

  async function handleBuy() {
    if (busy.current) return;
    const check = validateConsumerName(name);
    if (!check.ok) {
      setNotice({
        tone: "ng",
        text: "名前が未設定です。設定画面で入れてください",
      });
      return;
    }
    // 売れていない小分けのうち、番号が小さいほうから、選んだ個数（売れていれば、この時点で offer は sold で、ここへは来ない）
    const targets = [...lot.lot_portions]
      .sort((a, b) => a.no - b.no)
      .filter((p) => p.sold_at === null)
      .slice(0, qty);
    if (targets.length === 0) {
      setNotice({ tone: "ng", text: `${lot.species}は売り切れです` });
      onSettled();
      return;
    }
    busy.current = true;
    setBuying(true);
    setNotice(null);
    try {
      const result = await buyPortion(
        client,
        lot,
        targets.map((t) => t.id),
        check.buyer,
        new Date(),
        region,
      );
      setNotice(noticeOf(lot, result, region, targets.length));
      if (result.status === "bought") setBought(true);
      if (
        result.status === "sold_out" ||
        result.status === "closed" ||
        (result.status === "bought" && result.count < targets.length)
      ) {
        onSettled(); // 先に買われた分があるので、残りを取り直す
      }
    } catch (e) {
      console.error("購入の呼び出しで例外", e);
      setNotice({
        tone: "ng",
        text: "購入できませんでした。時間をおいてもう一度試してください",
      });
    } finally {
      busy.current = false;
      setBuying(false);
    }
  }

  // 結果の領域は常に描画し、中身だけ差し替える（読み上げが効くように）
  const noticeBox = (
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
  );

  if (bought) return <section aria-label="購入">{noticeBox}</section>;
  if (offer === "before") return null; // 競りのあいだは、値段も「買う」も出さない
  if (offer === "sold") {
    return (
      <section aria-label="購入" className="flex flex-col gap-3">
        <p className="text-center text-base font-medium text-muted-foreground">
          この魚は売れました
        </p>
        {noticeBox}
      </section>
    );
  }
  if (offer === "closed") {
    return (
      <section aria-label="購入" className="flex flex-col gap-3">
        <p className="text-center text-base font-medium text-muted-foreground">
          この魚の受付は終わりました
        </p>
        {noticeBox}
      </section>
    );
  }

  const nameOk = validateConsumerName(name).ok;
  const divided = lot.portions > 1;
  const price = portionPrice(lot.floor_price, lot.portions);
  const eachKg = portionKg(lot.amount_kg, lot.portions);
  const target = portionTarget(lot, qty);
  const fee = buyerFee(target, region);
  const per100g = pricePer100g(price, eachKg);
  const total = price * qty;
  return (
    <section
      aria-label="売れ残りを買う"
      className="flex flex-col gap-3 rounded-2xl border-2 border-shu/40 bg-card p-4 shadow-sm"
    >
      <h2 className="flex items-center gap-1.5 text-base font-bold text-shu">
        <ShoppingBag className="size-4" aria-hidden />
        売れ残りです・いま買えます
      </h2>
      <p className="text-sm text-muted-foreground tabular-nums">
        競りは終わりました。あと{" "}
        {formatCountdown(secondsUntilOfferEnd(lot, now))}
        のあいだ、
        {divided ? "先着で、1 人で何個でも" : "先着 1 人が下限価格で"}買えます
      </p>
      <p className="text-4xl leading-none font-bold tracking-tight text-shu tabular-nums">
        {yen(price)}
      </p>
      <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground tabular-nums">
        {divided ? (
          <span>
            1 つ {grams(eachKg)}・残り {remaining} /{" "}
            {lot.portions}
          </span>
        ) : (
          <span>{kg(lot.amount_kg)} まるごとの値段</span>
        )}
        {per100g !== null && <span>100g あたり {yen(per100g)}（目安）</span>}
      </p>
      <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground tabular-nums">
        <span>{shippingLabel(target, region)}</span>
        {fee !== null && (
          <span className="font-medium text-foreground">
            合計 {yen(total + fee)}
          </span>
        )}
      </p>
      {nameOk ? (
        <SettingsSummary
          href={CONSUMER_SETTINGS_PATH}
          linkLabel="設定で変える"
        >
          名前：{name.trim()}／届け先：{regionLabel(region)}
        </SettingsSummary>
      ) : (
        <SettingsSummary
          href={CONSUMER_SETTINGS_PATH}
          linkLabel="設定で入れる"
          warn
        >
          買うには、名前（ニックネームでも構いません）が必要です
        </SettingsSummary>
      )}
      {divided && remaining > 1 && (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="portion-qty"
            className="text-sm font-medium text-foreground"
          >
            買う数
          </label>
          <select
            id="portion-qty"
            value={qty}
            disabled={buying}
            onChange={(e) => setWanted(Number(e.target.value))}
            className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {Array.from({ length: remaining }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} つ
              </option>
            ))}
          </select>
          {qty > 1 && (
            <p className="text-sm text-muted-foreground tabular-nums">
              {qty} つで {yen(total)}・{grams(eachKg * qty)}
            </p>
          )}
        </div>
      )}
      <Button
        variant="shu"
        size="lg"
        className="h-12 w-full text-lg font-bold tracking-widest"
        aria-label={`${lot.species}を買う`}
        disabled={buying}
        onClick={() => void handleBuy()}
      >
        {divided ? `${qty} つ買う` : "買う"}
      </Button>
      {noticeBox}
    </section>
  );
}
