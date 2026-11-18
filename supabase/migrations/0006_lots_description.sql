-- 0001 → … → 0006 の順に流す。0006 のあとに 0001 だけ流し直すと、0001 の revoke で
-- description の insert 権限が外れ、出品が拒否される（その場合は末尾の grant を流し直す）
-- 説明文（任意）。出品画面で AI の下書きを出品者が直したもので、消費者版の魚の情報ページに出す。
-- web/src/lib/lot.ts の DESCRIPTION_MAX_LENGTH と同じ 300 文字まで。既存の行は null のまま
alter table public.lots add column if not exists description text;

alter table public.lots drop constraint if exists lots_description_len;
alter table public.lots add constraint lots_description_len
  check (description is null or char_length(description) <= 300);

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される
grant insert (description) on public.lots to anon, authenticated;
