-- 出品者のプロフィール（lots.seller_*）の境界を、anon ロールで確かめる（#51。0012）。
-- 全体を 1 つのトランザクションで流し、最後に rollback する。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）
begin;

create function pg_temp.expect(label text, actual boolean, expected boolean) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '失敗: % （期待 %, 実際 %）', label, expected, actual;
  end if;
  raise notice 'ok: %', label;
end $$;

-- anon として出品を 1 件入れる。入れば true、拒否（権限・check 制約）なら false。
-- プロフィールの 5 列だけ引数で変える（null なら送らない値＝null）
create function pg_temp.sell(p_boat text, p_method text, p_note text, p_face text, p_icon text)
returns boolean language plpgsql as $$
begin
  set local role anon;
  begin
    insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                             starts_at, duration_sec, decline_sec, seller,
                             seller_boat, seller_method, seller_note, seller_face_url, seller_icon)
    values ('マダイ', 3, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
            now(), 600, 300, 'テスト水産',
            p_boat, p_method, p_note, p_face, p_icon);
  exception when others then
    reset role;
    return false;
  end;
  reset role;
  return true;
end $$;

do $$
declare
  v_face text := 'https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/123e4567-e89b-12d3-a456-426614174000.jpg';
begin
  -- 1. 全部なし・全部あり（顔写真）・全部あり（アイコン）は入る
  perform pg_temp.expect('プロフィールなしで入る', pg_temp.sell(null, null, null, null, null), true);
  perform pg_temp.expect('顔写真つきで入る', pg_temp.sell('第三海幸丸', '一本釣り', 'よろしく', v_face, null), true);
  perform pg_temp.expect('アイコンつきで入る', pg_temp.sell('第三海幸丸', '一本釣り', 'よろしく', null, 'boat'), true);
  foreach v_face in array array['boat', 'fish', 'wave', 'anchor', 'rod', 'shrimp'] loop
    perform pg_temp.expect('アイコン ' || v_face || ' が入る', pg_temp.sell(null, null, null, null, v_face), true);
  end loop;
end $$;

do $$
declare
  v_face text := 'https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/123e4567-e89b-12d3-a456-426614174000.jpg';
begin
  -- 2. 文字数の境界（コードポイントで数える。絵文字 1 つは 1 文字）
  perform pg_temp.expect('船名 30 文字は入る', pg_temp.sell(repeat('あ', 30), null, null, null, null), true);
  perform pg_temp.expect('船名 31 文字は入らない', pg_temp.sell(repeat('あ', 31), null, null, null, null), false);
  perform pg_temp.expect('船名 30 文字（絵文字）は入る', pg_temp.sell(repeat('🐟', 30), null, null, null, null), true);
  perform pg_temp.expect('船名 31 文字（絵文字）は入らない', pg_temp.sell(repeat('🐟', 31), null, null, null, null), false);
  perform pg_temp.expect('漁法 100 文字は入る', pg_temp.sell(null, repeat('あ', 100), null, null, null), true);
  perform pg_temp.expect('漁法 101 文字は入らない', pg_temp.sell(null, repeat('あ', 101), null, null, null), false);
  perform pg_temp.expect('ひとこと 100 文字は入る', pg_temp.sell(null, null, repeat('あ', 100), null, null), true);
  perform pg_temp.expect('ひとこと 101 文字は入らない', pg_temp.sell(null, null, repeat('あ', 101), null, null), false);
  perform pg_temp.expect('空文字（船名）は入らない', pg_temp.sell('', null, null, null, null), false);
  perform pg_temp.expect('空文字（漁法）は入らない', pg_temp.sell(null, '', null, null, null), false);
  perform pg_temp.expect('空文字（ひとこと）は入らない', pg_temp.sell(null, null, '', null, null), false);

  -- 3. 顔写真の URL の形・アイコンの値
  perform pg_temp.expect('外部の URL の顔写真は入らない',
    pg_temp.sell(null, null, null, 'https://example.com/a.jpg', null), false);
  perform pg_temp.expect('別のバケットの顔写真は入らない',
    pg_temp.sell(null, null, null, replace(v_face, 'lot-photos', 'other'), null), false);
  perform pg_temp.expect('http の顔写真は入らない',
    pg_temp.sell(null, null, null, replace(v_face, 'https', 'http'), null), false);
  perform pg_temp.expect('決まった値以外のアイコンは入らない', pg_temp.sell(null, null, null, null, 'ship'), false);
  perform pg_temp.expect('絵文字そのもののアイコンは入らない', pg_temp.sell(null, null, null, null, '⛵'), false);
  perform pg_temp.expect('大文字のアイコンは入らない', pg_temp.sell(null, null, null, null, 'Boat'), false);

  -- 4. 顔写真とアイコンは両方入れられない
  perform pg_temp.expect('顔写真とアイコンの両方は入らない', pg_temp.sell(null, null, null, v_face, 'boat'), false);
end $$;

-- 5. 出品後は書き換えられない（update の列権限が無い）
do $$
declare
  v_id uuid;
  ok boolean := false;
begin
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller, seller_boat)
  values ('マダイ', 3, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
          now(), 600, 300, 'テスト水産', '第三海幸丸')
  returning id into v_id;

  set local role anon;
  begin
    update public.lots set seller_boat = '別の船' where id = v_id;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('anon は seller_boat を update できない', ok, false);

  ok := false;
  set local role anon;
  begin
    update public.lots set seller_icon = 'fish' where id = v_id;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('anon は seller_icon を update できない', ok, false);

  if not exists (select 1 from public.lots where id = v_id and seller_boat = '第三海幸丸' and seller_icon is null) then
    raise exception '失敗: プロフィールが書き換わった';
  end if;
end $$;

-- 6. 5 列とも NULL 可・default なし（既存の行は null のまま）
do $$
begin
  if (select count(*) from information_schema.columns
       where table_schema = 'public' and table_name = 'lots'
         and column_name in ('seller_boat', 'seller_method', 'seller_note', 'seller_face_url', 'seller_icon')
         and is_nullable = 'YES' and column_default is null) <> 5 then
    raise exception '失敗: プロフィールの 5 列が NULL 可・default なしになっていない';
  end if;
  raise notice 'ok: プロフィールの 5 列は NULL 可・default なし';
end $$;

rollback;
