-- lots の購入の policy の境界を、anon ロールで確かめる（#49 で作り、#66 で小分けに寄せたあとの形。
-- lots_buy・lots_buy_guard。消費者の小分けの購入は 15_lot_portions.sql）。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。now() はトランザクションの間ずっと同じ値なので、
-- 終了時刻を now() からの差で作れば「終了ちょうど」を正確に作れる。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）
begin;

-- 1 ロットを作る（superuser として）。終了時刻（end_at）を渡す。開始は 600 秒前
create function pg_temp.mk(end_at timestamptz) returns uuid language sql as $$
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller)
  values ('マダイ', 3, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
          end_at - interval '600 seconds', 600, 300, 'テスト水産')
  returning id
$$;

-- anon として lots の購入の更新を 1 回試す。ちょうど 1 行更新できたら true。0 行（using が通らない）も、
-- 例外（with check・権限・check 制約に違反）も false
create function pg_temp.buy(p_id uuid, p_kind text, p_price int, p_region text default null)
returns boolean language plpgsql as $$
declare n int;
begin
  set local role anon;
  begin
    update public.lots
       set buyer = 'テスト', buyer_kind = p_kind, buyer_region = p_region,
           sold_price = p_price, sold_at = now()
     where id = p_id;
    get diagnostics n = row_count;
  exception when others then
    n := 0;
  end;
  reset role;
  return n = 1;
end $$;

create function pg_temp.expect(label text, actual boolean, expected boolean) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

-- 1. 競り中（終了の 1 秒前）：業者の購入（kind 既定 business）は通る。送った価格は DB が決め直す（0018。18_buy_price.sql）。
-- 消費者のラベルは通らない
select pg_temp.expect('競り中：業者は買える',pg_temp.buy(pg_temp.mk(now() + interval '1 second'), 'business', 700), true);
select pg_temp.expect('競り中：consumer のラベルでは買えない', pg_temp.buy(pg_temp.mk(now() + interval '1 second'), 'consumer', 400), false);

-- 2. 終了ちょうど（now() = 終了）以降：lots は誰も買えない（消費者は lot_portions を買う）
select pg_temp.expect('終了ちょうど：業者は買えない', pg_temp.buy(pg_temp.mk(now()), 'business', 400), false);
select pg_temp.expect('終了ちょうど：消費者のラベルでも lots は買えない（#66 で小分けに寄せた）', pg_temp.buy(pg_temp.mk(now()), 'consumer', 400), false);
select pg_temp.expect('終了の 30 分後の 1 秒前：lots は買えない', pg_temp.buy(pg_temp.mk(now() - interval '30 minutes' + interval '1 second'), 'consumer', 400), false);

-- 3. 開始前（待機中）：どちらも買えない
select pg_temp.expect('待機中：業者は買えない', pg_temp.buy(pg_temp.mk(now() + interval '1 hour'), 'business', 700), false);
select pg_temp.expect('待機中：消費者のラベルでは買えない', pg_temp.buy(pg_temp.mk(now() + interval '1 hour'), 'consumer', 400), false);

-- 4. 先着 1 人：買われた行は、誰も買い直せない
do $$
declare lid uuid := pg_temp.mk(now() + interval '1 second');
begin
  perform pg_temp.expect('先着：1 人目の業者は買える', pg_temp.buy(lid, 'business', 700), true);
  perform pg_temp.expect('先着：2 人目の業者は買えない', pg_temp.buy(lid, 'business', 700), false);
end $$;

-- 5. 地域（0009）：9 区分の外は拒否、区分内は通る。記録した値が残る。
-- 値段は DB が決める（0018）：開始から 599 秒後で decline_sec 300 を過ぎているので、送った 700 ではなく下限の 400
select pg_temp.expect('地域が区分の外なら買えない', pg_temp.buy(pg_temp.mk(now() + interval '1 second'), 'business', 700, 'どこか'), false);
do $$
declare lid uuid := pg_temp.mk(now() + interval '1 second');
begin
  perform pg_temp.expect('地域つきで買える', pg_temp.buy(lid, 'business', 700, '関東'), true);
  if not exists (select 1 from public.lots where lots.id = lid
                 and buyer_kind = 'business' and buyer_region = '関東' and sold_price = 400) then
    raise exception '失敗: 購入の記録が違う';
  end if;
  raise notice 'ok: 購入は buyer_kind / buyer_region / sold_price を残す';
end $$;

-- 6. 出品（insert）では buyer_kind を決められない（列の権限が無い）
do $$
declare ok boolean := false;
begin
  set local role anon;
  begin
    insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                             starts_at, duration_sec, decline_sec, seller, buyer_kind)
    values ('マダイ', 3, '活け締め', '七尾', now(), 1000, 400, now(), 600, 300, 'テスト水産', 'consumer');
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('出品で buyer_kind を指定できない', ok, false);
end $$;

rollback;
