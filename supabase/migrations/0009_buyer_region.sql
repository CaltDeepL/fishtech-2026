-- 0001 → … → 0009 の順に流す。**本番では、このファイルを流してからアプリをマージする**
-- （先にアプリが出ると、購入が buyer_region を送って拒否される）。
-- 0009 のあとに 0001 だけ流し直すと、0001 の revoke で buyer_region の update 権限が外れる
-- （その場合は末尾の grant を流し直す）。何度流しても同じ結果になる（冪等）

-- 買い手の届け先の地域（#48）。購入のときに、画面が端末に覚えている地域（#44）を一緒に書く。
-- 消費者版の「食べたい」済みの魚に「〇〇の△△に届きます」と出すために使う。
-- 住所ではなく 9 区分の地域（都道府県より粗い）。0009 より前の購入と、地域を送らない購入は null のまま
alter table public.lots add column if not exists buyer_region text;

-- 値の集合は web/src/lib/shipping.ts の REGIONS と同じ。足す・変えるときは両方を直す
alter table public.lots drop constraint if exists lots_buyer_region_values;
alter table public.lots add constraint lots_buyer_region_values
  check (
    buyer_region is null
    or buyer_region in ('北陸', '中部', '関西', '関東', '東北', '中国・四国', '九州', '北海道', '沖縄')
  );

-- 0001 は列単位の grant。足さないと、購入（update）が拒否される。
-- 行の条件は lots_buy（0003）のまま：売れていない競り中の行だけが更新できる
grant update (buyer_region) on public.lots to anon, authenticated;
