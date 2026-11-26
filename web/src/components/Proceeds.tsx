import { yen } from "@/lib/format";
import {
  DEFAULT_REGION,
  FEE_RATE,
  netProceeds,
  boxesOf,
  shippingFee,
  type ShippingPayer,
} from "@/lib/shipping";

type Props = {
  amountKg: string; // 出品フォームの値（入力途中の文字列）
  startPrice: string;
  floorPrice: string;
  payer: ShippingPayer;
};

// validateLotForm と同じ。"1e3" や "0x10" は数として扱わない
const parseAmount = (s: string) =>
  /^\d+(\.\d+)?$/.test(s.trim()) && Number(s) > 0 ? Number(s) : null;
// 赤字は「−¥100」と出す（yen(-100) の「¥-100」は読みにくい）
const signedYen = (n: number) => (n < 0 ? `−${yen(-n)}` : yen(n));
const parsePrice = (s: string) =>
  /^\d+$/.test(s.trim()) && Number(s) > 0 ? Number(s) : null;

// 出品者向けの手取りの目安（#44）。出品者は買い手の届け先を知らないので、届け先は既定の地域で計算する。
// 手数料・運賃は仮の値（lib/shipping.ts）。価格がどちらも未入力なら何も出さない
export function Proceeds({ amountKg, startPrice, floorPrice, payer }: Props) {
  const start = parsePrice(startPrice);
  const floor = parsePrice(floorPrice);
  if (start === null && floor === null) return null;

  const amount = parseAmount(amountKg);
  const shipping = amount === null ? null : shippingFee(amount, DEFAULT_REGION);
  const boxCount = amount === null ? 0 : (boxesOf(amount)?.length ?? 0);
  const boxes = boxCount > 1 ? `${boxCount} 箱・` : ""; // 25 kg を超えると箱を分ける
  const net = (price: number) => netProceeds(price, shipping ?? 0, payer).net;
  // 出品者負担で、下限価格まで下がると赤字（手取りがマイナス）になるときだけ注意を出す
  const losing =
    payer === "seller" && shipping !== null && floor !== null && net(floor) < 0;
  const feePct = Math.round(FEE_RATE * 100);

  return (
    <section
      role="region"
      aria-label="手取りの目安"
      className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 p-3 text-sm"
    >
      <p className="font-medium">
        手取りの目安：
        {start !== null && `開始 ${signedYen(net(start))}`}
        {start !== null && floor !== null && "・"}
        {floor !== null && `下限 ${signedYen(net(floor))}`}
      </p>
      {shipping === null ? (
        <p>量（kg）を入れると、送料の目安が出ます</p>
      ) : payer === "seller" ? (
        <p>
          送料 {yen(shipping)}（{boxes}届け先が{DEFAULT_REGION}
          （豊洲）の場合）を出品者が払います
        </p>
      ) : (
        <p>
          送料は購入者が払います（{boxes}
          {DEFAULT_REGION}（豊洲）までなら {yen(shipping)}）
        </p>
      )}
      {losing && (
        <p className="font-medium text-destructive">
          下限価格では赤字になります（送料が手取りを上回る）。運送費に見合いません
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        手数料 {feePct}% と、石川発クール便の送料は仮の値です
      </p>
    </section>
  );
}
