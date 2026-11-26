-- 「食べたい」の理由（wants.reason）の境界を、anon ロールで確かめる（#50。0011）。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）
begin;

-- 検証用の魚を 1 つ作る（superuser として）
create function pg_temp.mk() returns uuid language sql as $$
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller)
  values ('マダイ', 3, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
          now(), 600, 300, 'テスト水産')
  returning id
$$;

-- anon として「食べたい」を 1 件入れる。入れば true、拒否（権限・check 制約）なら false。
-- p_reason が null のときは reason を送らない（列を指定しない）
create function pg_temp.want(p_lot uuid, p_reason text) returns boolean language plpgsql as $$
begin
  set local role anon;
  begin
    if p_reason is null then
      insert into public.wants (lot_id, device_id) values (p_lot, gen_random_uuid());
    else
      insert into public.wants (lot_id, device_id, reason) values (p_lot, gen_random_uuid(), p_reason);
    end if;
  exception when others then
    reset role;
    return false;
  end;
  reset role;
  return true;
end $$;

create function pg_temp.expect(label text, actual boolean, expected boolean) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

do $$
declare v_lot uuid := pg_temp.mk();
begin
  -- 1. 理由なし・決まった 5 つの値は入る
  perform pg_temp.expect('理由なしで入る', pg_temp.want(v_lot, null), true);
  perform pg_temp.expect('sashimi が入る', pg_temp.want(v_lot, 'sashimi'), true);
  perform pg_temp.expect('grill が入る', pg_temp.want(v_lot, 'grill'), true);
  perform pg_temp.expect('simmer が入る', pg_temp.want(v_lot, 'simmer'), true);
  perform pg_temp.expect('fry が入る', pg_temp.want(v_lot, 'fry'), true);
  perform pg_temp.expect('other が入る', pg_temp.want(v_lot, 'other'), true);

  -- 2. 決まった値以外は check 制約で拒否される（表示名・大文字・空文字も）
  perform pg_temp.expect('決まった値以外は入らない', pg_temp.want(v_lot, 'boil'), false);
  perform pg_temp.expect('表示名（刺身）は入らない', pg_temp.want(v_lot, '刺身'), false);
  perform pg_temp.expect('大文字は入らない', pg_temp.want(v_lot, 'Sashimi'), false);
  perform pg_temp.expect('空文字は入らない', pg_temp.want(v_lot, ''), false);

  -- 3. 入った行は、理由なし 1・理由つき 5（拒否された行は残らない）
  if (select count(*) from public.wants w where w.lot_id = v_lot) <> 6
     or (select count(*) from public.wants w where w.lot_id = v_lot and w.reason is null) <> 1 then
    raise exception '失敗: wants の件数が違う';
  end if;
  raise notice 'ok: 入った行は 6 件（理由なし 1・理由つき 5）';
end $$;

-- 4. 後から理由を変えられない（update の権限も policy も無い）
do $$
declare
  v_lot uuid := pg_temp.mk();
  ok boolean := false;
begin
  perform pg_temp.want(v_lot, 'sashimi');
  set local role anon;
  begin
    update public.wants set reason = 'fry' where wants.lot_id = v_lot;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('anon は reason を update できない', ok, false);
  if not exists (select 1 from public.wants w where w.lot_id = v_lot and w.reason = 'sashimi') then
    raise exception '失敗: 理由が書き換わった';
  end if;
end $$;

-- 5. 既存の「食べたい」（理由なし）が、0011 を流しても残る＝列は NULL 可で、default なし
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'wants' and column_name = 'reason'
       and is_nullable = 'YES' and column_default is null
  ) then
    raise exception '失敗: wants.reason が NULL 可・default なしになっていない';
  end if;
  raise notice 'ok: wants.reason は NULL 可・default なし（既存の行は理由なしになる）';
end $$;

rollback;
