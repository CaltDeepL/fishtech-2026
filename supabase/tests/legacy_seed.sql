-- 0015（小分け）より前の形の行を、使い捨ての DB に入れる（scripts/test_db.sh が、migration の 1 回目と 2 回目のあいだに流す）。
-- 2 回目の 0015 が、これらの行を小分けの行へ移すことを、15_lot_portions.sql が確かめる。
-- 行は commit する（テスト本体の rollback では消えない）。id は固定で、テストが引く。
-- 全員が「小分けの行を持たない」形：0015 より前に出品された行と同じ（d1 だけは、分ける数が 4 のまま行を持たない）
insert into public.lots (id, species, amount_kg, method, origin, landed_at, start_price, floor_price,
                         starts_at, duration_sec, decline_sec, seller)
select v.id, 'マダイ', 3, '活け締め', '七尾', now() - interval '3 days', 1000, 400,
       now() - interval '2 days', 600, 300, 'テスト水産'
from (values
  ('00000000-0000-4000-8000-0000000000a1'::uuid),   -- a1：消費者に売れた（0010 の形）
  ('00000000-0000-4000-8000-0000000000b1'::uuid),   -- b1：業者が競りで買った
  ('00000000-0000-4000-8000-0000000000c1'::uuid),   -- c1：売れ残り
  ('00000000-0000-4000-8000-0000000000d1'::uuid)    -- d1：分ける数 4 で、小分けの行を持たない（0015 のあとの 2 段目の失敗）
) as v(id);

update public.lots set portions = 4 where id = '00000000-0000-4000-8000-0000000000d1';

update public.lots
   set buyer = '消費者A', buyer_kind = 'consumer', buyer_region = '関東',
       sold_price = 400, sold_at = now() - interval '2 days' + interval '700 seconds'
 where id = '00000000-0000-4000-8000-0000000000a1';

update public.lots
   set buyer = '業者B', sold_price = 700, sold_at = now() - interval '2 days' + interval '100 seconds'
 where id = '00000000-0000-4000-8000-0000000000b1';
