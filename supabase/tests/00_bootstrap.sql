-- 素の Postgres に、Supabase が最初から持っているものの最小の代用を作る（scripts/test_db.sh が最初に流す）。
-- 本物の Supabase には流さない（ロール・スキーマが既にあり、衝突する）。
-- 足りないもの：anon / authenticated ロール、storage スキーマ（0008 が参照）、supabase_realtime の publication（0001 が参照）
create role anon nologin;
create role authenticated nologin;
grant usage on schema public to anon, authenticated;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text
);
alter table storage.objects enable row level security;

create publication supabase_realtime;
