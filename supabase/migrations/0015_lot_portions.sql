-- 0001 → … → 0015 の順に流す。**本番では、このファイルを流してからアプリをマージする**
-- （先にアプリが出ると、出品が portions を送って拒否され、小分けの表も読めない）。冪等（何度流しても同じ）。
-- 0015 のあとに 0001 だけ流し直すと、0001 の revoke で portions の insert 権限が外れる
-- （その場合は末尾の grant を流し直す）。0010 の lots_buy_consumer と lots_buy_guard は、この中で作り直す。
-- 流し終えたあと、これより前の画面（0010 の形）は、消費者の購入ができなくなる（小分けの行に移すため）。
-- ADR 0006（#66）

-- 売れ残りの魚を小分けにして、消費者が先着で複数人買えるようにする。
-- 消費者の購入は、分ける数が 1 のロットも含めて、すべて lot_portions の更新にする（判定の道を 1 つにする）。
-- lots.sold_at は「業者が競りで買った」だけの意味になる。

-- 1. 分ける数（出品のときに選ぶ。1・2・4。既定は 1）。
-- 値の集合は web/src/lib/lot.ts の PORTIONS と同じ。足す・変えるときは両方を直す
alter table public.lots add column if not exists portions integer not null default 1;

alter table public.lots drop constraint if exists lots_portions_values;
alter table public.lots add constraint lots_portions_values check (portions in (1, 2, 4));

-- 2. 小分け。1 行 = 1 つの小分け。出品のあとに、画面が portions 個ぶんを作る（番号は 1 から）。
-- 売れた記録（buyer・buyer_region・sold_price・sold_at）は lots の購入と同じ形で、3 列は全部入るか全部 null
create table if not exists public.lot_portions (
  id           uuid primary key default gen_random_uuid(),
  lot_id       uuid not null references public.lots (id) on delete cascade,
  no           integer not null,
  buyer        text,
  buyer_region text,
  sold_price   integer,
  sold_at      timestamptz,
  created_at   timestamptz not null default now(),
  constraint lot_portions_lot_no_key unique (lot_id, no),
  constraint lot_portions_no_positive check (no >= 1),
  constraint lot_portions_sold_all_or_none check (
    (buyer is null and sold_price is null and sold_at is null)
    or (buyer is not null and sold_price is not null and sold_at is not null)
  ),
  constraint lot_portions_sold_price_positive check (sold_price is null or sold_price > 0),
  -- 値の集合は 0009 の lots_buyer_region_values と同じ（web/src/lib/shipping.ts の REGIONS）
  constraint lot_portions_buyer_region_values check (
    buyer_region is null
    or buyer_region in ('北陸', '中部', '関西', '関東', '東北', '中国・四国', '九州', '北海道', '沖縄')
  )
);
-- 一意制約 (lot_id, no) の index が lot_id の検索にも効く（別の index は作らない）

alter table public.lot_portions enable row level security;

-- 既定の広い権限をいったん外し、必要な列だけ許す
revoke all on public.lot_portions from anon, authenticated;
grant select on public.lot_portions to anon, authenticated;
grant insert (lot_id, no) on public.lot_portions to anon, authenticated;   -- 小分けの行を作る（売れた記録は書けない）
grant update (buyer, buyer_region, sold_price, sold_at)
  on public.lot_portions to anon, authenticated;                           -- 購入（lot_id・no は書き換えられない）
-- delete は policy も権限も作らない（不可）

-- 分ける数は出品のときに決める（出品後に変えない：update の権限は与えない）
grant insert (portions) on public.lots to anon, authenticated;

drop policy if exists lot_portions_select on public.lot_portions;
create policy lot_portions_select on public.lot_portions for select to anon, authenticated using (true);

-- 小分けの行を作る：番号は 1〜そのロットの分ける数。同じ番号は (lot_id, no) の一意制約で 2 重に作れない
drop policy if exists lot_portions_insert on public.lot_portions;
create policy lot_portions_insert on public.lot_portions for insert to anon, authenticated
  with check (
    no <= (select l.portions from public.lots l where l.id = lot_portions.lot_id)
  );

-- 消費者の購入：終了ちょうどから 30 分の直前まで、売れていない小分けを 1 つずつ先着で買える。時刻は DB の now()。
--   終了 = starts_at + duration_sec。画面の lotStatus / consumerOffer（web/src/lib/auction.ts）と同じ半開区間：
--   終了ちょうどから買える（now() >= 終了）、終了の 30 分後ちょうどには買えない（now() < 終了 + 30 分）
--   30 分は web/src/lib/auction.ts の CONSUMER_WINDOW_SEC（1800 秒）と同じ。変えるときは両方を直す
--   業者が競りで買ったロット（lots.sold_at が入っている）の小分けは買えない
--   先着：同じ行への 2 人目の更新は、1 人目の commit のあとに using を評価し直されて、0 行になる
--   値段：ceil(下限価格 ÷ 分ける数)。円未満は切り上げ（画面の portionPrice と同じ。変えるときは両方を直す）
drop policy if exists lot_portions_buy on public.lot_portions;
create policy lot_portions_buy on public.lot_portions for update to anon, authenticated
  using (
    sold_at is null
    and exists (
      select 1 from public.lots l
      where l.id = lot_portions.lot_id
        and l.sold_at is null
        and now() >= l.starts_at + make_interval(secs => l.duration_sec)
        and now() < l.starts_at + make_interval(secs => l.duration_sec) + interval '30 minutes'
    )
  )
  with check (
    sold_at is not null
    and sold_price = (
      select ceil(l.floor_price::numeric / l.portions)::integer
      from public.lots l where l.id = lot_portions.lot_id
    )
  );

-- 3. lots 側：消費者が lots を直接買う道は無くす（0010 の lots_buy_consumer）。
-- lots_buy（0003）は変えない：競り中の業者の購入だけが通る。
-- lots_buy_guard（0010）は、競り中で business の購入だけを要求する形に小さくする
-- （permissive の policy がもう 1 つ増えたときに、終了後の任意の購入が通らないようにする備え）。
-- 注意：この guard は anon / authenticated の「lots へのすべての update」に効く。
-- 出品者の編集など別の update を足すときは、この条件に合わせるか guard を見直す
drop policy if exists lots_buy_consumer on public.lots;

drop policy if exists lots_buy_guard on public.lots;
create policy lots_buy_guard on public.lots as restrictive for update to anon, authenticated
  using (true)
  with check (
    now() < starts_at + make_interval(secs => duration_sec)
    and buyer_kind = 'business'
  );

-- 4. 既存のロットを、小分けの行に寄せる（0015 より前の出品と、消費者の購入）。
-- どれも何度流しても同じ結果になる。
-- 4-a. 小分けの行を持たない全ロットに、番号 1〜portions の行を作る。
-- 0015 を最初に流すときは、全ロットが portions = 1（既定）なので、番号 1 の行が 1 つできる。
-- アプリが出たあとに流し直したときは、出品の 2 段目に失敗した portions = 2・4 のロットにも、番号 1〜portions の行ができる
insert into public.lot_portions (lot_id, no)
select l.id, g.no
from public.lots l
cross join lateral generate_series(1, l.portions) as g(no)
where not exists (select 1 from public.lot_portions p where p.lot_id = l.id)
on conflict (lot_id, no) do nothing;

-- 4-b. 消費者に売れていた分（0010 の buyer_kind = consumer）を、番号 1 の行へ写し、lots 側の購入の列を空にする。
-- 1 つの文で行う（写しただけで消し忘れる・消しただけで写し忘れることが無い）。
-- buyer_kind の列は消さない（使わなくなるだけ。元に戻せる）
with moved as (
  update public.lot_portions p
     set buyer = l.buyer, buyer_region = l.buyer_region, sold_price = l.sold_price, sold_at = l.sold_at
    from public.lots l
   where p.lot_id = l.id
     and p.no = 1
     and p.sold_at is null
     and l.buyer_kind = 'consumer'
     and l.sold_at is not null
  returning p.lot_id
)
update public.lots
   set buyer = null, buyer_region = null, sold_price = null, sold_at = null
 where id in (select lot_id from moved);

-- 5. リアルタイム配信（画面が、売れた分の減りを取り直す）。既に入っていればスキップ（0001 と同じ書き方）
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lot_portions'
  ) then
    alter publication supabase_realtime add table public.lot_portions;
  end if;
end $$;
