-- ブランド（lots.brand）の境界を、anon ロールで確かめる（#62。0014）。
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
-- p_brand が null のときは brand を送らない（列を指定しない）
create function pg_temp.sell(p_brand text) returns boolean language plpgsql as $$
begin
  set local role anon;
  begin
    if p_brand is null then
      insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                               starts_at, duration_sec, decline_sec, seller)
      values ('ズワイガニ', 1, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
              now(), 600, 300, 'テスト水産');
    else
      insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                               starts_at, duration_sec, decline_sec, seller, brand)
      values ('ズワイガニ', 1, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
              now(), 600, 300, 'テスト水産', p_brand);
    end if;
  exception when others then
    reset role;
    return false;
  end;
  reset role;
  return true;
end $$;

do $$
begin
  -- 1. ブランドなし・許可リストの 6 つは入る
  perform pg_temp.expect('ブランドなしで入る', pg_temp.sell(null), true);
  perform pg_temp.expect('kano_gani が入る', pg_temp.sell('kano_gani'), true);
  perform pg_temp.expect('kobako_gani が入る', pg_temp.sell('kobako_gani'), true);
  perform pg_temp.expect('noto_kanburi が入る', pg_temp.sell('noto_kanburi'), true);
  perform pg_temp.expect('noto_torigai が入る', pg_temp.sell('noto_torigai'), true);
  perform pg_temp.expect('wajima_awabi が入る', pg_temp.sell('wajima_awabi'), true);
  perform pg_temp.expect('wajima_sazae が入る', pg_temp.sell('wajima_sazae'), true);

  -- 2. 許可リスト以外は check 制約で拒否される（表示名・大文字・空文字・上位の等級も）
  perform pg_temp.expect('許可外の値は入らない', pg_temp.sell('kaga'), false);
  perform pg_temp.expect('表示名（加能ガニ）は入らない', pg_temp.sell('加能ガニ'), false);
  perform pg_temp.expect('大文字は入らない', pg_temp.sell('Kano_gani'), false);
  perform pg_temp.expect('空文字は入らない', pg_temp.sell(''), false);
  perform pg_temp.expect('上位の等級（輝）は入らない', pg_temp.sell('kagayaki'), false);
  perform pg_temp.expect('候補 C（能登ふぐ）は入らない', pg_temp.sell('noto_fugu'), false);

  -- 3. 入った行は、ブランドなし 1・ブランドあり 6（拒否された行は残らない）。
  -- 数えるのはこのテストが入れた行（ズワイガニ）だけ。legacy_seed.sql の行（マダイ）は数えない
  if (select count(*) from public.lots where species = 'ズワイガニ' and brand is null) <> 1
     or (select count(*) from public.lots where species = 'ズワイガニ' and brand is not null) <> 6 then
    raise exception '失敗: lots の件数が違う';
  end if;
  raise notice 'ok: 入った行は 7 件（ブランドなし 1・あり 6）';
end $$;

-- 4. 出品後は書き換えられない（update の列権限が無い）。null から付けることも、付いた値を変えることもできない
do $$
declare
  v_none uuid;
  v_set uuid;
  ok boolean := false;
begin
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller)
  values ('ズワイガニ', 1, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
          now(), 600, 300, 'テスト水産')
  returning id into v_none;
  insert into public.lots (species, amount_kg, method, origin, landed_at, start_price, floor_price,
                           starts_at, duration_sec, decline_sec, seller, brand)
  values ('ズワイガニ', 1, '活け締め', '七尾', now() - interval '1 day', 1000, 400,
          now(), 600, 300, 'テスト水産', 'kano_gani')
  returning id into v_set;

  set local role anon;
  begin
    update public.lots set brand = 'kobako_gani' where id = v_set;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('anon は付いたブランドを update できない', ok, false);

  ok := false;
  set local role anon;
  begin
    update public.lots set brand = 'kano_gani' where id = v_none;
    ok := true;
  exception when insufficient_privilege then
    ok := false;
  end;
  reset role;
  perform pg_temp.expect('anon はブランドなしの出品に後から付けられない', ok, false);

  if not exists (select 1 from public.lots where id = v_set and brand = 'kano_gani')
     or not exists (select 1 from public.lots where id = v_none and brand is null) then
    raise exception '失敗: ブランドが書き換わった';
  end if;
end $$;

-- 5. 列は NULL 可・default なし（既存の行は null のまま）
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'lots' and column_name = 'brand'
       and is_nullable = 'YES' and column_default is null
  ) then
    raise exception '失敗: lots.brand が NULL 可・default なしになっていない';
  end if;
  raise notice 'ok: lots.brand は NULL 可・default なし（既存の行はブランドなしになる）';
end $$;

rollback;
