-- 0001 → … → 0010 の順に流す。**本番では、このファイルを流してからアプリをマージする**
-- （先にアプリが出ると、「食べたい」の一覧が buyer_kind を読んで拒否される）。
-- 0010 のあとに 0001 だけ流し直すと、0001 の revoke で buyer_kind の update 権限が外れる
-- （その場合は末尾の grant を流し直す）。0003 のあとに 0001 だけ流し直したときと同じく、
-- lots_buy は旧い定義に戻る。何度流しても同じ結果になる（冪等）。確かめ方：scripts/test_db.sh

-- 売れ残りの魚を、消費者が買える（#49、ADR 0005）。
-- 終了後 30 分のあいだ、売れていないロットを、消費者が下限価格で先着 1 人だけ買える。
-- 買ったのが業者か消費者かは buyer_kind で分ける。buyer / sold_price / sold_at は業者の購入と同じ列を使うので、
-- 「売れた」の判定（sold_at）は 1 つのまま。既存の行と、列を送らない業者の購入は business になる
alter table public.lots add column if not exists buyer_kind text not null default 'business';

alter table public.lots drop constraint if exists lots_buyer_kind_values;
alter table public.lots add constraint lots_buyer_kind_values
  check (buyer_kind in ('business', 'consumer'));

-- 0001 は列単位の grant。足さないと、消費者の購入（update）が拒否される。
-- insert は許さない：出品のときに buyer_kind を決められない
grant update (buyer_kind) on public.lots to anon, authenticated;

-- 終了 = starts_at + duration_sec。画面の lotStatus / consumerOffer（web/src/lib/auction.ts）と同じ半開区間：
--   終了ちょうどから買える（now() >= 終了）、終了の 30 分後ちょうどには買えない（now() < 終了 + 30 分）
-- 30 分は web/src/lib/auction.ts の CONSUMER_WINDOW_SEC（1800 秒）と同じ。変えるときは両方を直す

-- 消費者の購入：売れていない行のうち、終了後 30 分以内のものだけ更新できる。時刻は DB の now()
drop policy if exists lots_buy_consumer on public.lots;
create policy lots_buy_consumer on public.lots for update to anon, authenticated
  using (
    sold_at is null
    and now() >= starts_at + make_interval(secs => duration_sec)
    and now() < starts_at + make_interval(secs => duration_sec) + interval '30 minutes'
  )
  with check (sold_at is not null);

-- 購入の更新に、時間帯ごとの「中身」の条件をかける（restrictive：ほかの policy と AND になる）。
-- 必要な理由：update の with check は、permissive の policy をまたいで OR になる。
-- lots_buy の with check（sold_at is not null）だけで通るので、これが無いと、
-- 終了後 30 分のあいだに、任意の価格・business のラベルで買えてしまう。
--   競り中（now() < 終了）　　：業者の購入だけ（buyer_kind = business。価格は従来どおり画面を信用する）
--   終了後（now() >= 終了）　 ：消費者の購入だけ。価格は下限価格（floor_price）でなければならない
-- lots_buy（0003）は変えない。業者の購入は、これまでと同じ更新がそのまま通る。
-- 注意：この guard は anon / authenticated の「すべての update」に効く。今は update できる列が購入の列だけだが、
-- 出品者の編集など別の update を足すときは、この条件に合わせるか guard を見直す
drop policy if exists lots_buy_guard on public.lots;
create policy lots_buy_guard on public.lots as restrictive for update to anon, authenticated
  using (true)
  with check (
    (now() < starts_at + make_interval(secs => duration_sec) and buyer_kind = 'business')
    or (
      now() >= starts_at + make_interval(secs => duration_sec)
      and buyer_kind = 'consumer'
      and sold_price = floor_price
    )
  );
