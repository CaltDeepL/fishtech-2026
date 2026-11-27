-- 0001 → … → 0012 の順に流す。本番では、このファイルを流してからアプリをマージする
-- （先にアプリが出ると、出品がプロフィールの列を送って拒否される）。
-- 0012 のあとに 0001 だけ流し直すと、0001 の revoke でプロフィール列の insert 権限が外れる
-- （その場合は末尾の grant を流し直す）。何度流しても同じ結果になる（冪等）

-- 出品者のプロフィール（#51）。誰が獲って誰が出したのかを、魚のページと一覧に出す。
-- 出品ごとに lots の列として持つ（出品者の表は作らない。ログインが無いので、出品者を一意にできない。ADR 0001）。
-- すべて任意なので null 可。既存の行は null のまま。
--   seller_boat      船名           web/src/lib/lot.ts の SELLER_BOAT_MAX_LENGTH（30）と同じ
--   seller_method    漁法のこだわり   SELLER_METHOD_MAX_LENGTH（100）と同じ
--   seller_note      ひとこと        SELLER_NOTE_MAX_LENGTH（100）と同じ
--   seller_face_url  顔写真（Storage の公開 URL。#47 と同じバケット lot-photos）
--   seller_icon      アイコンのキー   web/src/lib/sellerIcon.ts の SELLER_ICONS と同じ 6 つ
-- 顔写真とアイコンはどちらか一方だけ（両方は入れない）
alter table public.lots add column if not exists seller_boat text;
alter table public.lots add column if not exists seller_method text;
alter table public.lots add column if not exists seller_note text;
alter table public.lots add column if not exists seller_face_url text;
alter table public.lots add column if not exists seller_icon text;

-- 空文字は入れない（画面は空欄を null にして送る）。文字数は Postgres の char_length（コードポイント）で数える
alter table public.lots drop constraint if exists lots_seller_boat_len;
alter table public.lots add constraint lots_seller_boat_len
  check (seller_boat is null or char_length(seller_boat) between 1 and 30);

alter table public.lots drop constraint if exists lots_seller_method_len;
alter table public.lots add constraint lots_seller_method_len
  check (seller_method is null or char_length(seller_method) between 1 and 100);

alter table public.lots drop constraint if exists lots_seller_note_len;
alter table public.lots add constraint lots_seller_note_len
  check (seller_note is null or char_length(seller_note) between 1 and 100);

-- 顔写真の URL の形は photo_url（0008 の lots_photo_url_shape）と同じ。外部の URL を <img> に差し込ませない
alter table public.lots drop constraint if exists lots_seller_face_url_shape;
alter table public.lots add constraint lots_seller_face_url_shape
  check (
    seller_face_url is null
    or seller_face_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/lot-photos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

alter table public.lots drop constraint if exists lots_seller_icon_values;
alter table public.lots add constraint lots_seller_icon_values
  check (seller_icon is null or seller_icon in ('boat', 'fish', 'wave', 'anchor', 'rod', 'shrimp'));

alter table public.lots drop constraint if exists lots_seller_face_xor_icon;
alter table public.lots add constraint lots_seller_face_xor_icon
  check (seller_face_url is null or seller_icon is null);

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される。
-- update は許さない（出品後は誰も書き換えられない。lots_buy_guard（0010）は update だけに効くので、insert には影響しない）
grant insert (seller_boat, seller_method, seller_note, seller_face_url, seller_icon)
  on public.lots to anon, authenticated;
