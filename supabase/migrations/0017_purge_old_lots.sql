-- 0001 → … → 0017 の順に流す。冪等（何度流しても同じ）。
-- 0016 のあとに流す。**本番では、先に Supabase の管理画面で pg_cron 拡張を有効にしてから流す**
-- （無いと、関数だけ作って定期実行の登録は飛ばす。あとで拡張を入れたら、このファイルを流し直す）。
-- ADR 0008

-- 出品（lots）を、購入できる時間が終わってから 7 日たったら消す。wants・lot_portions は on delete cascade で一緒に消える。
-- 「購入できる時間の終わり」= starts_at + duration_sec + 30 分（web/src/lib/auction.ts の CONSUMER_WINDOW_SEC と同じ。変えるときは両方を直す）。
-- 7 日は ADR 0008 の決定。変えるときは、この関数と ADR を直す。
-- 写真（Storage の lot-photos）の実体は消さない（ADR 0004 の受け入れた欠点のまま。自動削除は別の課題）。
create or replace function public.purge_old_lots() returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.lots
   where starts_at + duration_sec * interval '1 second' + interval '30 minutes' + interval '7 days' < now();
  get diagnostics n = row_count;
  return n;
end $$;

-- 画面（anon・authenticated）から呼べないようにする。消せるのは、定期実行（postgres）と管理画面だけ
revoke all on function public.purge_old_lots() from public, anon, authenticated;

-- pg_cron が入っているときだけ、毎日 1 回（UTC 18:00 = 日本時間 3:00）に呼ぶ。
-- 同じ名前の登録があれば先に外して、作り直す（流し直しても 1 件のまま）
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'purge-old-lots';
    perform cron.schedule('purge-old-lots', '0 18 * * *', 'select public.purge_old_lots()');
  else
    raise notice 'pg_cron が無いので、purge-old-lots の定期実行は登録しません（拡張を有効にしてから、このファイルを流し直す）';
  end if;
end $do$;
