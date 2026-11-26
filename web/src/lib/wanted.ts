import type { WantedFish } from "./auction.ts";

export type DeliveryNote = { sold: boolean; text: string };

// 「食べたい」を押した魚の、売れ先の文言（#48）。売れたかどうかは sold_at で決める
// （buyer だけが入っている行は作らない：lots_sold_all_or_none）。
// 地域は 0009 より前の購入では null なので、そのときは屋号だけを出す。
// 買ったのが消費者のとき（#49）は、ニックネームを他の人に見せない（ADR 0005）。地域は都道府県より粗い区分なので出す
export function deliveryNote(fish: WantedFish): DeliveryNote {
  if (!fish.sold_at || !fish.buyer) {
    return { sold: false, text: "まだ売れていません" };
  }
  if (fish.buyer_kind === "consumer") {
    return {
      sold: true,
      text: fish.buyer_region
        ? `売れました（${fish.buyer_region}の個人の方に届きます）`
        : "売れました",
    };
  }
  const place = fish.buyer_region ? `${fish.buyer_region}の` : "";
  return { sold: true, text: `${place}${fish.buyer}に届きます` };
}
