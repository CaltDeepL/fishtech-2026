-- 購入は「売れていない」かつ「競り中（開始〜終了の間）」の行だけ。時刻は DB の now()
-- 境界は web/src/lib/auction.ts の lotStatus と同じ（開始 <= now < 終了）
-- 0001 → 0002 → 0003 の順に流す。0003 のあとに 0001 だけ流し直すと、lots_buy が旧い定義に戻る
-- 戻すときは 0001_init.sql の lots_buy（drop policy と create policy）を流し直す
drop policy if exists lots_buy on public.lots;
create policy lots_buy on public.lots for update to anon, authenticated
  using (
    sold_at is null
    and now() >= starts_at
    and now() < starts_at + make_interval(secs => duration_sec)
  )
  with check (sold_at is not null);  -- 売れていない行だけ → 先着 1 人
