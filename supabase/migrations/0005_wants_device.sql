-- 0001 → … → 0005 の順に流す。0005 のあとに 0001 だけ流し直すと、0001 の revoke で
-- device_id の insert 権限が外れ、「食べたい」が拒否される（その場合は末尾の grant を流し直す）
-- 「食べたい」の重複を止める端末 ID。画面が localStorage に持つ UUID（web/src/lib/device.ts）。
-- 同じ端末が同じ魚に 2 回押しても 1 件にする。ストレージを消せば変わるので、厳密な本人確認ではない
-- 既存の行は端末ごとの重複を判別できないので、1 行ずつ別の ID を振る
alter table public.wants add column if not exists device_id uuid;
update public.wants set device_id = gen_random_uuid() where device_id is null;
alter table public.wants alter column device_id set not null;

alter table public.wants drop constraint if exists wants_lot_device_key;
alter table public.wants add constraint wants_lot_device_key unique (lot_id, device_id);

-- 0001 は列単位の grant。足さないと、「食べたい」（insert）が拒否される
grant insert (device_id) on public.wants to anon, authenticated;
