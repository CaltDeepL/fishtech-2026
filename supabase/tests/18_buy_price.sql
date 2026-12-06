-- 業者の購入の値段と時刻を DB が決める（0018、ADR 0009）ことを、anon ロールで確かめる。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。now() はトランザクションの間ずっと同じ値なので、
-- 開始時刻を now() からの差で作れば、経過秒数（＝値段）を正確に作れる。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）。
-- 画面（web/src/lib/lots.ts の buyLot）が送る更新と同じ形：update ... where id = ... and sold_at is null
begin;

create function pg_temp.expect_int(label text, actual int, expected int) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

-- 1 ロットを作る（superuser として）。開始は elapsed 秒前、締切 600 秒
create function pg_temp.mk(elapsed_sec numeric, p_start int, p_floor int, p_decline int) returns uuid
language sql as $$
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller)
  values ('マダイ', 3, '活け締め', '七尾', now() - interval '1 day', p_start, p_floor,
          now() - make_interval(secs => elapsed_sec), 600, p_decline, 'テスト水産')
  returning id
$$;

-- anon として、値段 p_price・時刻 p_at を送って買う。記録された値段を返す（買えなければ -1）
create function pg_temp.buy(p_id uuid, p_price int, p_at timestamptz default now()) returns int
language plpgsql as $$
declare n int;
        v int;
begin
  set local role anon;
  begin
    update public.lots
       set buyer = 'テスト', buyer_region = '関東', sold_price = p_price, sold_at = p_at
     where id = p_id and sold_at is null;
    get diagnostics n = row_count;
  exception when others then
    n := 0;
  end;
  reset role;
  if n <> 1 then return -1; end if;
  select sold_price into v from public.lots where id = p_id;
  return v;
end $$;

-- 1. 下がり切る前に下限価格を送っても、その時点の競り値で記録される（1000 → 400 を 300 秒、150 秒後 = 700）
select pg_temp.expect_int('競りの途中：下限価格を送っても、その時点の値段（700）で記録される',
  pg_temp.buy(pg_temp.mk(150, 1000, 400, 300), 400), 700);

-- 2. 開始価格より高く払うと送っても、その時点の値段で記録される（多く払うこともできない）
select pg_temp.expect_int('競りの途中：開始価格を送っても、その時点の値段（700）で記録される',
  pg_temp.buy(pg_temp.mk(150, 1000, 400, 300), 1000), 700);

-- 3. 開始直後（1 秒後）：1000 - 600 × 1 / 300 = 998
select pg_temp.expect_int('開始の 1 秒後：998',
  pg_temp.buy(pg_temp.mk(1, 1000, 400, 300), 400), 998);

-- 4. 四捨五入：ちょうど 0.5 は切り上げる（画面の Math.round と同じ。web/src/lib/auction.test.ts と揃える）
--    1001 - 601 × 1 / 2 = 700.5 → 701
select pg_temp.expect_int('ちょうど 0.5：700.5 は 701',
  pg_temp.buy(pg_temp.mk(1, 1001, 400, 2), 400), 701);

-- 5. 小数の秒：1000 - 600 × 0.5 / 300 = 999
select pg_temp.expect_int('開始の 0.5 秒後：999',
  pg_temp.buy(pg_temp.mk(0.5, 1000, 400, 300), 400), 999);

-- 6. 下がり切ったあと（decline_sec ちょうど・過ぎたあと）は下限価格
select pg_temp.expect_int('decline_sec ちょうど：下限の 400',
  pg_temp.buy(pg_temp.mk(300, 1000, 400, 300), 1000), 400);
select pg_temp.expect_int('decline_sec を過ぎたあと：下限の 400',
  pg_temp.buy(pg_temp.mk(599, 1000, 400, 300), 1000), 400);

-- 7. 時刻：送った sold_at（1 日前）は使わず、DB の now() で記録される
do $$
declare lid uuid := pg_temp.mk(150, 1000, 400, 300);
begin
  perform pg_temp.buy(lid, 700, now() - interval '1 day');
  if not exists (select 1 from public.lots where id = lid and sold_at = now()) then
    raise exception '失敗: sold_at が DB の now() になっていない';
  end if;
  raise notice 'ok: 送った sold_at ではなく、DB の now() で記録される';
end $$;

-- 8. 今までの守りは変わらない：先着 1 人、締切を過ぎたら買えない
do $$
declare lid uuid := pg_temp.mk(150, 1000, 400, 300);
begin
  perform pg_temp.expect_int('先着：1 人目は買える', pg_temp.buy(lid, 700), 700);
  perform pg_temp.expect_int('先着：2 人目は買えない', pg_temp.buy(lid, 700), -1);
end $$;
select pg_temp.expect_int('締切（600 秒）ちょうど：買えない',
  pg_temp.buy(pg_temp.mk(600, 1000, 400, 300), 400), -1);

-- 9. 管理者（superuser）が手で記録を直すときは、送った値のまま残る（決め直すのは画面からの購入だけ）
do $$
declare lid uuid := pg_temp.mk(150, 1000, 400, 300);
begin
  update public.lots set buyer = '管理者', sold_price = 900, sold_at = now() - interval '1 hour' where id = lid;
  if not exists (select 1 from public.lots where id = lid
                 and sold_price = 900 and sold_at = now() - interval '1 hour') then
    raise exception '失敗: 管理者の更新が書き換わった';
  end if;
  raise notice 'ok: 管理者の更新は、送った値段・時刻のまま';
end $$;

rollback;
