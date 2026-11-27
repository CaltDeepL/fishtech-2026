import {
  consumerOffer,
  portionsAllSold,
  remainingPortions,
  type WantedFish,
} from "./auction.ts";

export type DeliveryNote = { sold: boolean; text: string };

// 「食べたい」を押した魚の、売れ先の文言（#48）。
// 業者が競りで丸ごと買った魚は sold_at と buyer で決める（buyer だけが入っている行は作らない：lots_sold_all_or_none）。
// 地域は 0009 より前の購入では null なので、そのときは屋号だけを出す。
// 消費者が買った分は小分けの行（lot_portions。#66）にあり、売れた数だけで決める：全部売れたら「売れました」
// （ニックネームと地域は読まない。ADR 0005・0006）、一部だけなら売れた数を出して売れた扱いにしない。
// 「残り」を言うのは、まだ買える窓の中だけ（窓が閉じたあとに「残り」と出ると、まだ買えるように読める）
export function deliveryNote(fish: WantedFish, now: Date): DeliveryNote {
  if (fish.sold_at && fish.buyer) {
    const place = fish.buyer_region ? `${fish.buyer_region}の` : "";
    return { sold: true, text: `${place}${fish.buyer}に届きます` };
  }
  if (portionsAllSold(fish.lot_portions)) {
    return { sold: true, text: "売れました（個人の方に届きます）" };
  }
  const left = remainingPortions(fish.lot_portions);
  if (fish.lot_portions.length > 0 && left < fish.lot_portions.length) {
    const total = fish.lot_portions.length;
    const open = consumerOffer(fish, now) === "open";
    return {
      sold: false,
      text: open
        ? `一部売れました（残り ${left} / ${total}）`
        : `一部売れました（${total - left} / ${total}）`,
    };
  }
  return { sold: false, text: "まだ売れていません" };
}
