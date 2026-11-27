-- 0001 → … → 0016 の順に流す。冪等（何度流しても同じ）。
-- 0015 のあとに流す。**本番では、このファイルを流してからアプリをマージする**
-- （先にアプリが出ると、分ける数に 3・5 などを送った出品が、0015 の check で拒否される）。
-- ADR 0007

-- 分ける数を、1・2・4 の三択から 1〜10 の整数へ広げる。
-- 範囲は web/src/lib/lot.ts の PORTIONS_MIN・PORTIONS_MAX と同じ。変えるときは両方を直す。
-- 購入の policy（lot_portions_buy）と、小分けの行の insert（lot_portions_insert）は変えない：
-- どちらも行ごとに判定し、分ける数は列から読むので、数が増えてもそのまま動く。
-- 消費者のまとめ買いは、買う行を複数まとめた 1 回の更新で、行ごとに policy が先着を守る。
alter table public.lots drop constraint if exists lots_portions_values;
alter table public.lots add constraint lots_portions_values check (portions between 1 and 10);
