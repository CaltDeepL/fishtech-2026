-- 0001 → … → 0008 の順に流す。本番では、このファイルを流してからアプリをマージする
-- （先にアプリが出ると、出品が photo_url を送って拒否される）。
-- 0008 のあとに 0001 だけ流し直すと、0001 の revoke で photo_url の insert 権限が外れる
-- （その場合は末尾の grant を流し直す）。何度流しても同じ結果になる（冪等）

-- 出品の写真（#47、ADR 0004）。画面がブラウザで縮めた JPEG を下のバケットに置き、その公開 URL をここに残す。
-- 写真は任意なので null 可。既存の行は null のまま
alter table public.lots add column if not exists photo_url text;

-- 形だけ検査する：https の *.supabase.co の公開バケット lot-photos の直下にある uuid.jpg。
-- 外部の URL を <img> に差し込ませない。自分のプロジェクトかどうかは画面側（web/src/lib/photo.ts の
-- isPhotoUrl）が接続先と突き合わせる。独自ドメインを使うようになったら、この式を直す
alter table public.lots drop constraint if exists lots_photo_url_shape;
alter table public.lots add constraint lots_photo_url_shape
  check (
    photo_url is null
    or photo_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/lot-photos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される。update は許さない（出品後に差し替えない）
grant insert (photo_url) on public.lots to anon, authenticated;

-- 写真のバケット。公開（URL を知っていれば誰でも読める）。画像は JPEG だけ・1 枚 2 MB まで（Storage 側の制限）。
-- web/src/lib/photo.ts の PHOTO_MAX_BYTES と同じ 2 MB（2097152 バイト）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lot-photos', 'lot-photos', true, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 置けるのは、このバケットの直下の uuid.jpg だけ（フォルダ・ほかの名前は不可）。
-- select・update・delete の policy は作らない：一覧の取得・上書き・削除はできない。
-- 公開バケットの URL での表示は、select の policy が無くても読める
drop policy if exists lot_photos_insert on storage.objects;
create policy lot_photos_insert on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'lot-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );
