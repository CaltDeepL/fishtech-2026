-- 売れ残りの小分け（#66、ADR 0006。lots.portions・lot_portions とその policy）を、anon ロールで確かめる。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。now() はトランザクションの間ずっと同じ値なので、
-- 終了時刻を now() からの差で作れば「終了ちょうど」「30 分ちょうど」を正確に作れる。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）。
-- 「同じ行を 2 人が買う」は、1 つ目の更新が済んだ行に 2 つ目が当たる順で確かめる（行ロック後の再評価は Postgres の挙動）
begin;

-- 1 ロットを作る（superuser として）。p_rows が true なら、小分けの行（1〜p_portions）も作る
create function pg_temp.mk(end_at timestamptz, p_portions int default 1, p_floor int default 400,
                           p_rows boolean default true) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller, portions)
  values ('マダイ', 4, '活け締め', '七尾', now() - interval '1 day', 1000, p_floor,
          end_at - interval '600 seconds', 600, 300, 'テスト水産', p_portions)
  returning id into v;
  if p_rows then
    insert into public.lot_portions (lot_id, no) select v, g from generate_series(1, p_portions) g;
  end if;
  return v;
end $$;

-- anon として、小分けの購入を 1 回試す。ちょうど 1 行更新できたら true。0 行（using が通らない）も、
-- 例外（with check・権限・check 制約に違反）も false
create function pg_temp.buy(p_lot uuid, p_no int, p_price int, p_region text default null)
returns boolean language plpgsql as $$
declare n int;
begin
  set local role anon;
  begin
    update public.lot_portions
       set buyer = 'テスト', buyer_region = p_region, sold_price = p_price, sold_at = now()
     where lot_id = p_lot and no = p_no;
    get diagnostics n = row_count;
  exception when others then
    n := 0;
  end;
  reset role;
  return n = 1;
end $$;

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

-- anon として、分ける数を指定して出品できるか
create function pg_temp.sell(p_portions int) returns boolean language plpgsql as $$
declare ok boolean;
begin
  set local role anon;
  begin
    insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                             starts_at, duration_sec, decline_sec, seller, portions)
    values ('マダイ', 4, '活け締め', '七尾', now(), 1000, 400, now(), 600, 300, 'テスト水産', p_portions);
    ok := true;
  exception when others then
    ok := false;
  end;
  reset role;
  return ok;
end $$;

create function pg_temp.expect(label text, actual boolean, expected boolean) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

-- 1. 窓：終了ちょうどから 30 分の直前まで。競り中・待機中・30 分ちょうど以降は買えない
select pg_temp.expect('競り中（終了の 1 秒前）：小分けは買えない', pg_temp.buy(pg_temp.mk(now() + interval '1 second'), 1, 400), false);
select pg_temp.expect('待機中：小分けは買えない', pg_temp.buy(pg_temp.mk(now() + interval '1 hour'), 1, 400), false);
select pg_temp.expect('終了ちょうど：買える', pg_temp.buy(pg_temp.mk(now()), 1, 400), true);
select pg_temp.expect('終了の 30 分後の 1 秒前：買える', pg_temp.buy(pg_temp.mk(now() - interval '30 minutes' + interval '1 second'), 1, 400), true);
select pg_temp.expect('終了の 30 分後ちょうど：買えない', pg_temp.buy(pg_temp.mk(now() - interval '30 minutes'), 1, 400), false);
select pg_temp.expect('終了の 30 分後の 1 秒後：買えない', pg_temp.buy(pg_temp.mk(now() - interval '30 minutes' - interval '1 second'), 1, 400), false);

-- 2. 値段：ceil(下限価格 ÷ 分ける数)。円未満は切り上げ
select pg_temp.expect('数 1：下限価格（400）で買える', pg_temp.buy(pg_temp.mk(now(), 1, 400), 1, 400), true);
select pg_temp.expect('数 1：399 は買えない', pg_temp.buy(pg_temp.mk(now(), 1, 400), 1, 399), false);
select pg_temp.expect('数 1：401 は買えない', pg_temp.buy(pg_temp.mk(now(), 1, 400), 1, 401), false);
select pg_temp.expect('数 2：200（400 ÷ 2）で買える', pg_temp.buy(pg_temp.mk(now(), 2, 400), 1, 200), true);
select pg_temp.expect('数 2：400（丸ごとの値段）では買えない', pg_temp.buy(pg_temp.mk(now(), 2, 400), 1, 400), false);
select pg_temp.expect('数 4：100（400 ÷ 4）で買える', pg_temp.buy(pg_temp.mk(now(), 4, 400), 1, 100), true);
select pg_temp.expect('数 4：99 は買えない', pg_temp.buy(pg_temp.mk(now(), 4, 400), 1, 99), false);
select pg_temp.expect('数 4・下限 401：101（100.25 を切り上げ）で買える', pg_temp.buy(pg_temp.mk(now(), 4, 401), 1, 101), true);
select pg_temp.expect('数 4・下限 401：100（切り捨て）では買えない', pg_temp.buy(pg_temp.mk(now(), 4, 401), 1, 100), false);
select pg_temp.expect('数 2・下限 401：201（200.5 を切り上げ）で買える', pg_temp.buy(pg_temp.mk(now(), 2, 401), 1, 201), true);

-- 3. 先着：同じ小分けは 1 人だけ。別の小分けは別の人が買える
do $$
declare lid uuid := pg_temp.mk(now(), 4, 400);
begin
  perform pg_temp.expect('先着：1 人目は小分け 1 を買える', pg_temp.buy(lid, 1, 100), true);
  perform pg_temp.expect('先着：2 人目は同じ小分け 1 を買えない', pg_temp.buy(lid, 1, 100), false);
  perform pg_temp.expect('別の小分け 2 は、別の人が買える', pg_temp.buy(lid, 2, 100), true);
  perform pg_temp.expect('小分け 3 も買える', pg_temp.buy(lid, 3, 100), true);
  perform pg_temp.expect('小分け 4 も買える', pg_temp.buy(lid, 4, 100), true);
  perform pg_temp.expect('全部売れたあとは、どの小分けも買えない', pg_temp.buy(lid, 4, 100), false);
  if (select count(*) from public.lot_portions p where p.lot_id = lid and p.sold_at is not null) <> 4 then
    raise exception '失敗: 4 つとも売れた記録になっていない';
  end if;
  raise notice 'ok: 4 つとも売れた記録が残る';
end $$;

-- 4. 業者が丸ごと買ったロットの小分けは、買えない（lots.sold_at が入っている）
do $$
declare lid uuid := pg_temp.mk(now(), 2, 400);
begin
  update public.lots set buyer = '業者', sold_price = 700, sold_at = now() - interval '1 minute' where id = lid;
  perform pg_temp.expect('業者が買ったロットの小分け 1 は買えない', pg_temp.buy(lid, 1, 200), false);
  perform pg_temp.expect('業者が買ったロットの小分け 2 も買えない', pg_temp.buy(lid, 2, 200), false);
end $$;

-- 5. 売れた小分けは、書き換えられない（買い直し・名前の差し替え）
do $$
declare lid uuid := pg_temp.mk(now(), 2, 400);
        n int;
begin
  perform pg_temp.buy(lid, 1, 200);
  set local role anon;
  update public.lot_portions set buyer = 'のっとり' where lot_id = lid and no = 1;
  get diagnostics n = row_count;
  reset role;
  perform pg_temp.expect('売れた小分けの買い手は、書き換えられない', n = 0, true);
end $$;

-- 6. 地域：9 区分の外は拒否、区分内は通る。記録した値が残る
select pg_temp.expect('地域が区分の外なら買えない', pg_temp.buy(pg_temp.mk(now(), 2, 400), 1, 200, 'どこか'), false);
do $$
declare lid uuid := pg_temp.mk(now(), 2, 400);
begin
  perform pg_temp.expect('地域つきで買える', pg_temp.buy(lid, 1, 200, '関東'), true);
  if not exists (select 1 from public.lot_portions p where p.lot_id = lid and p.no = 1
                 and p.buyer = 'テスト' and p.buyer_region = '関東' and p.sold_price = 200) then
    raise exception '失敗: 小分けの購入の記録が違う';
  end if;
  raise notice 'ok: 小分けの購入は buyer / buyer_region / sold_price を残す';
end $$;

-- 7. 買う列以外は書けない（lot_id・no・id の付け替え）、削除もできない
do $$
declare lid uuid := pg_temp.mk(now(), 2, 400);
        ok boolean;
begin
  set local role anon;
  begin
    update public.lot_portions set no = 2 where lot_id = lid and no = 1;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  perform pg_temp.expect('no は書き換えられない（権限が無い）', ok, false);
  begin
    update public.lot_portions set lot_id = gen_random_uuid() where lot_id = lid and no = 1;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  perform pg_temp.expect('lot_id は書き換えられない（権限が無い）', ok, false);
  begin
    delete from public.lot_portions where lot_id = lid;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('小分けの行は削除できない（権限が無い）', ok, false);
end $$;

-- 8. 売却の 3 列は、全部入るか全部 null（買い手だけ・時刻だけの更新は拒否）
do $$
declare lid uuid := pg_temp.mk(now(), 2, 400);
        ok boolean;
begin
  set local role anon;
  begin
    update public.lot_portions set buyer = 'テスト' where lot_id = lid and no = 1;
    ok := true;
  exception when others then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('買い手だけを入れる更新は通らない', ok, false);
end $$;

-- 9. 小分けの行を作る（insert）：番号は 1〜分ける数。重複・範囲外は拒否
do $$
declare lot2 uuid := pg_temp.mk(now(), 2, 400, false);
        lot4 uuid := pg_temp.mk(now(), 4, 400, false);
        lot1 uuid := pg_temp.mk(now(), 1, 400, false);
begin
  perform pg_temp.expect('数 2：番号 1 は作れる', pg_temp.ins(lot2, 1), true);
  perform pg_temp.expect('数 2：番号 2 は作れる', pg_temp.ins(lot2, 2), true);
  perform pg_temp.expect('数 2：番号 3（分ける数を超える）は作れない', pg_temp.ins(lot2, 3), false);
  perform pg_temp.expect('数 2：番号 1 の 2 重作成は作れない', pg_temp.ins(lot2, 1), false);
  perform pg_temp.expect('数 2：番号 0 は作れない', pg_temp.ins(lot2, 0), false);
  perform pg_temp.expect('数 2：番号 -1 は作れない', pg_temp.ins(lot2, -1), false);
  perform pg_temp.expect('数 4：番号 4 は作れる', pg_temp.ins(lot4, 4), true);
  perform pg_temp.expect('数 4：番号 5 は作れない', pg_temp.ins(lot4, 5), false);
  perform pg_temp.expect('数 1：番号 1 は作れる', pg_temp.ins(lot1, 1), true);
  perform pg_temp.expect('数 1：番号 2 は作れない', pg_temp.ins(lot1, 2), false);
  perform pg_temp.expect('存在しないロットの小分けは作れない', pg_temp.ins(gen_random_uuid(), 1), false);
end $$;

-- 10. 小分けの行を作るときに、売却の列は決められない（購入の列は insert の権限が無い）
do $$
declare lid uuid := pg_temp.mk(now(), 2, 400, false);
        ok boolean;
begin
  set local role anon;
  begin
    insert into public.lot_portions (lot_id, no, buyer, sold_price, sold_at)
    values (lid, 1, 'テスト', 200, now());
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('小分けの行を、売れた状態で作れない', ok, false);
end $$;

-- 11. 出品：分ける数は 1〜10 の整数（既定は 1。0016 で 1・2・4 から広げた。ADR 0007）
select pg_temp.expect('出品：分ける数 1 は通る', pg_temp.sell(1), true);
select pg_temp.expect('出品：分ける数 2 は通る', pg_temp.sell(2), true);
select pg_temp.expect('出品：分ける数 3 は通る', pg_temp.sell(3), true);
select pg_temp.expect('出品：分ける数 4 は通る', pg_temp.sell(4), true);
select pg_temp.expect('出品：分ける数 8 は通る', pg_temp.sell(8), true);
select pg_temp.expect('出品：分ける数 10（上限）は通る', pg_temp.sell(10), true);
select pg_temp.expect('出品：分ける数 0 は拒否', pg_temp.sell(0), false);
select pg_temp.expect('出品：分ける数 11（上限を超える）は拒否', pg_temp.sell(11), false);
select pg_temp.expect('出品：分ける数 -1 は拒否', pg_temp.sell(-1), false);
do $$
declare p int;
begin
  set local role anon;
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller)
  values ('マダイ', 4, '活け締め', '七尾', now(), 1000, 400, now(), 600, 300, 'テスト水産')
  returning portions into p;
  reset role;
  if p is distinct from 1 then raise exception '失敗: 分ける数の既定が 1 でない（%）', p; end if;
  raise notice 'ok: 出品で分ける数を送らなければ 1';
end $$;

-- 12. 出品したあとに、分ける数は変えられない（update の権限が無い）
do $$
declare lid uuid := pg_temp.mk(now() + interval '1 hour', 1, 400);
        ok boolean;
begin
  set local role anon;
  begin
    update public.lots set portions = 4 where id = lid;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('出品後に portions を変えられない', ok, false);
end $$;

-- 13. 移行（0015）：0015 より前の形の行（legacy_seed.sql）が、数 1 の小分けの行に移っている
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000000a1';
  b uuid := '00000000-0000-4000-8000-0000000000b1';
  c uuid := '00000000-0000-4000-8000-0000000000c1';
  d uuid := '00000000-0000-4000-8000-0000000000d1';
begin
  if (select count(*) from public.lot_portions where lot_id in (a, b, c)) <> 3 then
    raise exception '失敗: 既存の 3 ロットが、1 ロット 1 行の小分けを持っていない';
  end if;
  raise notice 'ok: 既存のロットは、それぞれ数 1 の小分けを 1 行ずつ持つ';

  if not exists (select 1 from public.lot_portions p where p.lot_id = a and p.no = 1
                 and p.buyer = '消費者A' and p.buyer_region = '関東' and p.sold_price = 400 and p.sold_at is not null) then
    raise exception '失敗: 消費者に売れていた分が、小分けの行へ移っていない';
  end if;
  raise notice 'ok: 消費者に売れていた分は、小分けの行へ移る';

  if exists (select 1 from public.lots l where l.id = a
             and (l.buyer is not null or l.sold_price is not null or l.sold_at is not null)) then
    raise exception '失敗: 移したあとも、lots 側に消費者の購入が残っている';
  end if;
  raise notice 'ok: 移したあとは、lots 側の消費者の購入が消える（判定の道は 1 つ）';

  if not exists (select 1 from public.lots l where l.id = b and l.buyer = '業者B' and l.sold_price = 700 and l.sold_at is not null) then
    raise exception '失敗: 業者の購入が書き換わった';
  end if;
  if exists (select 1 from public.lot_portions p where p.lot_id in (b, c) and p.sold_at is not null) then
    raise exception '失敗: 業者が買った・売れ残りの小分けが、売れた記録になった';
  end if;
  raise notice 'ok: 業者の購入はそのまま、売れ残りは売れていないまま';

  -- 分ける数が 4 で行を持たないロットには、番号 1〜4 の 4 行ができる（番号 1 だけにならない）。
  -- migration は 3 回流している（1 回目のあとに seed を入れ、2 回目で移し、3 回目は移行済みのデータへの流し直し）
  if (select array_agg(p.no order by p.no) from public.lot_portions p where p.lot_id = d) is distinct from array[1, 2, 3, 4] then
    raise exception '失敗: 分ける数 4 のロットの小分けが、番号 1〜4 の 4 行になっていない';
  end if;
  if exists (select 1 from public.lot_portions p where p.lot_id = d and p.sold_at is not null) then
    raise exception '失敗: 流し直しで、小分けが売れた記録になった';
  end if;
  raise notice 'ok: 分ける数 4 で行の無いロットは、番号 1〜4 の行ができる。3 回流しても変わらない';

  -- 3 回目の流し直しのあとも、移した購入は残る
  if not exists (select 1 from public.lot_portions p where p.lot_id = a and p.no = 1 and p.buyer = '消費者A' and p.sold_price = 400) then
    raise exception '失敗: 流し直しで、移した購入が変わった';
  end if;
  raise notice 'ok: 流し直しても、移した購入は変わらない';
end $$;

rollback;
