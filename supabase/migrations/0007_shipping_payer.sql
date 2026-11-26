-- 0001 → … → 0007 の順に流す。本番では、このファイルを流してからアプリをマージする
-- （先にアプリが出ると、出品が shipping_payer を送って拒否される）。
-- 0007 のあとに 0001 だけ流し直すと、0001 の revoke で shipping_payer の insert 権限が外れる
-- （その場合は末尾の grant を流し直す）

-- 送料の負担者（#44）。seller = 出品者負担（送料込み）、buyer = 購入者負担（着払い）。
-- web/src/lib/shipping.ts の ShippingPayer と同じ値。既存の行は seller になる
alter table public.lots
  add column if not exists shipping_payer text not null default 'seller';

alter table public.lots drop constraint if exists lots_shipping_payer_valid;
alter table public.lots add constraint lots_shipping_payer_valid
  check (shipping_payer in ('seller', 'buyer'));

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される。update は許さない（出品後に変えない）
grant insert (shipping_payer) on public.lots to anon, authenticated;
