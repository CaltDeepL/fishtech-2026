-- 0013 のあとは、lots に seller_icon が無く、顔写真だけが残ることを確かめる（#51）。
-- 期待と違えば例外で止まる（scripts/test_db.sh が終了コードを見る）
begin;

do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'lots' and column_name = 'seller_icon') then
    raise exception '失敗: seller_icon が残っている';
  end if;
  raise notice 'ok: seller_icon の列は無い';

  if exists (select 1 from pg_constraint
              where conrelid = 'public.lots'::regclass
                and conname in ('lots_seller_icon_values', 'lots_seller_face_xor_icon')) then
    raise exception '失敗: アイコンの check 制約が残っている';
  end if;
  raise notice 'ok: アイコンの check 制約は無い';

  if (select count(*) from information_schema.columns
       where table_schema = 'public' and table_name = 'lots'
         and column_name in ('seller_boat', 'seller_method', 'seller_note', 'seller_face_url')) <> 4 then
    raise exception '失敗: 船名・漁法・ひとこと・顔写真の列が揃っていない';
  end if;
  raise notice 'ok: 船名・漁法・ひとこと・顔写真の列は残っている';
end $$;

rollback;
