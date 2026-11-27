-- 売れ残りのまとめ買い（複数の小分けを 1 回の更新で買う）と、分ける数 1〜10（0016、ADR 0007）を、anon ロールで確かめる。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。now() はトランザクションの間ずっと同じ値なので、
-- 終了時刻を now() からの差で作れば「終了ちょうど」「30 分ちょうど」を正確に作れる。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）。
-- 画面（web/src/lib/lots.ts の buyPortion）が送る更新と同じ形：update ... where id in (...) and sold_at is null
begin;

create function pg_temp.expect_int(label text, actual int, expected int) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

-- 1 ロットを作る（superuser として）。小分けの行（1〜p_portions）も作る
create function pg_temp.mk(end_at timestamptz, p_portions int, p_floor int default 400) returns uuid
language plpgsql as $$
declare v uuid;
begin
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller, portions)
  values ('マダイ', 4, '活け締め', '七尾', now() - interval '1 day', 1000, p_floor,
          end_at - interval '600 seconds', 600, 300, 'テスト水産', p_portions)
  returning id into v;
  insert into public.lot_portions (lot_id, no) select v, g from generate_series(1, p_portions) g;
  return v;
end $$;

-- anon として、番号 p_nos の小分けを 1 回の更新でまとめて買う。更新できた行数を返す。
-- 例外（with check・権限・check 制約に違反）は -1
create function pg_temp.buy_many(p_lot uuid, p_nos int[], p_price int) returns int
language plpgsql as $$
declare n int;
begin
  set local role anon;
  begin
    update public.lot_portions
       set buyer = 'テスト', buyer_region = null, sold_price = p_price, sold_at = now()
     where id in (select id from public.lot_portions where lot_id = p_lot and no = any(p_nos))
       and sold_at is null;
    get diagnostics n = row_count;
  exception when others then
    n := -1;
  end;
  reset role;
  return n;
end $$;

create function pg_temp.sold_count(p_lot uuid) returns int language sql as $$
  select count(*)::int from public.lot_portions where lot_id = p_lot and sold_at is not null
$$;

-- anon として、小分けの行を 1 つ作れるか
create function pg_temp.ins(p_lot uuid, p_no int) returns boolean language plpgsql as $$
declare ok boolean;
begin
  set local role anon;
  begin
    insert into public.lot_portions (lot_id, no) values (p_lot, p_no);
    ok := true;
  exception when others then
    ok := false;
  end;
  reset role;
  return ok;
end $$;

-- 1. まとめ買い：選んだ数だけ、1 回の更新で売れる
do $$
declare lid uuid := pg_temp.mk(now(), 4, 400);
begin
  perform pg_temp.expect_int('まとめ買い：3 つを 1 回で買うと 3 行が更新される', pg_temp.buy_many(lid, array[1, 2, 3], 100), 3);
  perform pg_temp.expect_int('まとめ買い：売れた行は 3 つ', pg_temp.sold_count(lid), 3);
  perform pg_temp.expect_int('まとめ買い：残りの 1 つも買える', pg_temp.buy_many(lid, array[4], 100), 1);
  perform pg_temp.expect_int('まとめ買い：全部売れたあとは 0 行', pg_temp.buy_many(lid, array[1, 2, 3, 4], 100), 0);
end $$;

-- 2. 先着：まとめて選んだうちの一部が先に売れていたら、売れていない行だけが買える（二重には売れない）
do $$
declare lid uuid := pg_temp.mk(now(), 4, 400);
begin
  perform pg_temp.expect_int('先着：小分け 2 を先に 1 つ買う', pg_temp.buy_many(lid, array[2], 100), 1);
  perform pg_temp.expect_int('先着：1・2・3 を選んでも、買えるのは売れていない 2 行', pg_temp.buy_many(lid, array[1, 2, 3], 100), 2);
  perform pg_temp.expect_int('先着：売れたのは合計 3 行', pg_temp.sold_count(lid), 3);
end $$;

-- 3. 値段が違う行が混ざったら、更新は丸ごと失敗する（一部だけ売れることはない）
do $$
declare lid uuid := pg_temp.mk(now(), 4, 400);
begin
  perform pg_temp.expect_int('値段：ceil(400 ÷ 4) = 100 でなければ拒否', pg_temp.buy_many(lid, array[1, 2], 99), -1);
  perform pg_temp.expect_int('値段：拒否されたら 1 行も売れない', pg_temp.sold_count(lid), 0);
end $$;

-- 4. 窓：終了ちょうどから 30 分の直前まで。まとめ買いも同じ窓で判定される
do $$
declare in_window uuid := pg_temp.mk(now(), 4, 400);
        after_close uuid := pg_temp.mk(now() - interval '30 minutes', 4, 400);
        in_auction uuid := pg_temp.mk(now() + interval '1 second', 4, 400);
begin
  perform pg_temp.expect_int('窓：終了ちょうどは買える', pg_temp.buy_many(in_window, array[1, 2], 100), 2);
  perform pg_temp.expect_int('窓：30 分ちょうどは 0 行', pg_temp.buy_many(after_close, array[1, 2], 100), 0);
  perform pg_temp.expect_int('窓：競り中は 0 行', pg_temp.buy_many(in_auction, array[1, 2], 100), 0);
end $$;

-- 5. 業者が丸ごと買ったロットは、まとめ買いもできない
do $$
declare lid uuid := pg_temp.mk(now(), 4, 400);
begin
  update public.lots set buyer = '業者', sold_price = 500, sold_at = now() - interval '1 second' where id = lid;
  perform pg_temp.expect_int('業者が買ったロットは 0 行', pg_temp.buy_many(lid, array[1, 2], 100), 0);
end $$;

-- 6. 分ける数 10（上限）：10 行を作れ、買う値段は ceil(下限価格 ÷ 10)。11 行目は作れない
do $$
declare lid uuid := pg_temp.mk(now(), 10, 405);
        n int;
begin
  perform pg_temp.expect_int('数 10・下限 405：41（40.5 を切り上げ）で 10 行まとめて買える', pg_temp.buy_many(lid, array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 41), 10);
  if pg_temp.ins(lid, 11) then raise exception '失敗: 数 10 で番号 11 が作れた'; end if;
  raise notice 'ok: 数 10：番号 11（分ける数を超える）は作れない';
  if pg_temp.ins(lid, 10) then raise exception '失敗: 番号 10 が 2 重に作れた'; end if;
  raise notice 'ok: 数 10：番号 10 の 2 重作成は作れない';
end $$;

rollback;
