-- 0001 → 0002 → 0003 → 0004 の順に流す。0004 のあとに 0001 だけ流し直すと、0001 の revoke で
-- seller の insert 権限が外れ、出品が拒否される（その場合は末尾の grant を流し直す）
-- 出品者（屋号）。消費者版の魚の情報ページに出す。web/src/lib/lot.ts の SELLER_MAX_LENGTH と同じ 30 文字まで
-- 既存の行は '不明' で埋める（この SQL を流したあと、旧い画面からの出品は seller が無く拒否される。画面を更新する）
alter table public.lots add column if not exists seller text;
update public.lots set seller = '不明' where seller is null;
alter table public.lots alter column seller set not null;

alter table public.lots drop constraint if exists lots_seller_len;
alter table public.lots add constraint lots_seller_len
  check (char_length(btrim(seller)) between 1 and 30);

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される
grant insert (seller) on public.lots to anon, authenticated;
