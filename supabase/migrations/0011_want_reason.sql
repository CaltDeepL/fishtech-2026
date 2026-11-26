-- 0001 → … → 0011 の順に流す。**本番では、このファイルを流してからアプリをマージする**
-- （先にアプリが出ると、業者版の一覧が wants.reason を読んで拒否される）。
-- 0011 のあとに 0001 だけ流し直すと、0001 の revoke で reason の insert 権限が外れ、
-- 「食べたい」が拒否される（その場合は末尾の grant を流し直す）。何度流しても同じ結果になる（冪等）。
-- 確かめ方：scripts/test_db.sh

-- 「食べたい」の理由のスタンプ（#50）。業者が、どう食べたいか（刺身・焼き・煮付け・揚げ・そのほか）を、
-- 仕入れと値付けに使う。NULL は理由なし（選ばなかった／0011 より前の行）。
-- 値は web/src/lib/wantReason.ts の WANT_REASONS と同じ。変えるときは両方を直す
alter table public.wants add column if not exists reason text;

alter table public.wants drop constraint if exists wants_reason_values;
alter table public.wants add constraint wants_reason_values
  check (reason is null or reason in ('sashimi', 'grill', 'simmer', 'fry', 'other'));

-- 0001 は列単位の grant。足さないと、理由つきの「食べたい」（insert）が拒否される。
-- update は許さない：押したあとに理由を変えられない（wants の update / delete は 0001 から不可のまま）
grant insert (reason) on public.wants to anon, authenticated;
