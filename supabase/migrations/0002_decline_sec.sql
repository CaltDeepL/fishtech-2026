-- 0001 → 0002 の順に流す。0002 のあとに 0001 だけ流し直すと、0001 の revoke で
-- decline_sec の insert 権限が外れ、出品が拒否される（その場合は末尾の grant を流し直す）
-- 競り下げで、下限価格まで下がり切るまでの秒数。duration_sec（締切）以内
alter table public.lots add column if not exists decline_sec integer;
update public.lots set decline_sec = duration_sec where decline_sec is null;
alter table public.lots alter column decline_sec set not null;

alter table public.lots drop constraint if exists lots_decline_within_duration;
alter table public.lots add constraint lots_decline_within_duration
  check (decline_sec > 0 and decline_sec <= duration_sec);

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される
grant insert (decline_sec) on public.lots to anon, authenticated;
