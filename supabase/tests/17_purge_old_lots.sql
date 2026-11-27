-- 7 日たった出品の自動削除（0017 の purge_old_lots()、ADR 0008）を確かめる。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。now() はトランザクションの間ずっと同じ値なので、
-- 終了時刻を now() からの差で作れば「7 日 + 30 分ちょうど」を正確に作れる。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）。
-- 消える条件：starts_at + duration_sec + 30 分 + 7 日 < now()（ちょうどは残る）
begin;

create function pg_temp.expect_int(label text, actual int, expected int) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

-- 1 ロットを作る（superuser として）。end_at は「競りの終了時刻」。小分けの行（1〜2）と「食べたい」も 1 件ずつ付ける
create function pg_temp.mk(end_at timestamptz) returns uuid
language plpgsql as $$
declare v uuid;
begin
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller, portions)
  values ('マダイ', 4, '活け締め', '七尾', now() - interval '30 days', 1000, 400,
          end_at - interval '600 seconds', 600, 300, 'テスト水産', 2)
  returning id into v;
  insert into public.lot_portions (lot_id, no) values (v, 1), (v, 2);
  insert into public.wants (lot_id, device_id) values (v, gen_random_uuid());
  return v;
end $$;

create function pg_temp.lot_exists(p_id uuid) returns int
language sql as $$ select count(*)::int from public.lots where id = p_id $$;

create temp table t (name text primary key, id uuid not null);
insert into t values
  ('future',   pg_temp.mk(now() + interval '10 minutes')),                                   -- これから終わる
  ('fresh',    pg_temp.mk(now() - interval '1 hour')),                                       -- 終わって 1 時間
  ('day6',     pg_temp.mk(now() - interval '6 days')),                                       -- 窓の終了（+30 分）から 7 日に足りない
  ('edge',     pg_temp.mk(now() - interval '7 days' - interval '30 minutes')),               -- 窓の終了からちょうど 7 日：残る
  ('over',     pg_temp.mk(now() - interval '7 days' - interval '30 minutes' - interval '1 second')),  -- 1 秒超えた：消える
  ('old',      pg_temp.mk(now() - interval '30 days'));                                      -- 30 日前：消える

-- 画面（anon・authenticated）からは呼べない
set local role anon;
do $$ begin
  perform public.purge_old_lots();
  raise exception '失敗: anon が purge_old_lots() を呼べてしまった';
exception when insufficient_privilege then
  raise notice 'ok: anon は purge_old_lots() を呼べない';
end $$;
reset role;

set local role authenticated;
do $$ begin
  perform public.purge_old_lots();
  raise exception '失敗: authenticated が purge_old_lots() を呼べてしまった';
exception when insufficient_privilege then
  raise notice 'ok: authenticated は purge_old_lots() を呼べない';
end $$;
reset role;

-- 呼ぶ前は全部ある
select pg_temp.expect_int('呼ぶ前：6 件ある', (select count(*)::int from public.lots l join t on t.id = l.id), 6);

-- 消えた件数が返る（テスト用の 2 件。ほかに古い行は無い）
select pg_temp.expect_int('over と old の 2 件が消えた', public.purge_old_lots(), 2);

select pg_temp.expect_int('future は残る', pg_temp.lot_exists((select id from t where name = 'future')), 1);
select pg_temp.expect_int('fresh は残る',  pg_temp.lot_exists((select id from t where name = 'fresh')), 1);
select pg_temp.expect_int('day6 は残る',   pg_temp.lot_exists((select id from t where name = 'day6')), 1);
select pg_temp.expect_int('edge（ちょうど 7 日）は残る', pg_temp.lot_exists((select id from t where name = 'edge')), 1);
select pg_temp.expect_int('over（1 秒超え）は消える', pg_temp.lot_exists((select id from t where name = 'over')), 0);
select pg_temp.expect_int('old は消える', pg_temp.lot_exists((select id from t where name = 'old')), 0);

-- 消えた出品の「食べたい」と小分けも一緒に消え、残った出品の分は残る
select pg_temp.expect_int('消えた出品の wants も消えた',
  (select count(*)::int from public.wants where lot_id in (select id from t where name in ('over', 'old'))), 0);
select pg_temp.expect_int('消えた出品の小分けも消えた',
  (select count(*)::int from public.lot_portions where lot_id in (select id from t where name in ('over', 'old'))), 0);
select pg_temp.expect_int('残った出品の wants は残る',
  (select count(*)::int from public.wants where lot_id in (select id from t where name in ('future', 'fresh', 'day6', 'edge'))), 4);
select pg_temp.expect_int('残った出品の小分けは残る',
  (select count(*)::int from public.lot_portions where lot_id in (select id from t where name in ('future', 'fresh', 'day6', 'edge'))), 8);

-- もう一度呼んでも、何も消えない（冪等）
select pg_temp.expect_int('2 回目は 0 件', public.purge_old_lots(), 0);

-- anon は今までどおり、出品を直接消せない（delete の権限を作っていない）
set local role anon;
do $$ begin
  delete from public.lots;
  raise exception '失敗: anon が lots を delete できてしまった';
exception when insufficient_privilege then
  raise notice 'ok: anon は lots を delete できない';
end $$;
reset role;

rollback;
