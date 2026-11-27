-- 0001 → … → 0014 の順に流す。本番では、このファイルを流してからアプリをマージする
-- （先にアプリが出ると、出品が brand を送って拒否される）。冪等（何度流しても同じ）。
-- 0014 のあとに 0001 だけ流し直すと、0001 の revoke で brand の insert 権限が外れる
-- （その場合は末尾の grant を流し直す）

-- ブランド（#62）。出品者が出品フォームで選ぶ、石川県「百万石の極み」の水産物 6 品目（任意。null = なし）。
-- web/src/lib/brand.ts の BRANDS と同じ値（web/src/lib/brand.test.ts が、この check の値と突き合わせる）。
-- 真偽は確かめない（出品者の申告）。許可リストは docs/brand-badge-allowlist.md の候補 A。
--   kano_gani 加能ガニ / kobako_gani 香箱ガニ / noto_kanburi 天然能登寒ぶり /
--   noto_torigai 能登とり貝 / wajima_awabi 輪島海女採りあわび / wajima_sazae 輪島海女採りさざえ
-- 見直す条件：ブランドが増えて、この check の更新が頻繁になるなら、別テーブルにする（ADR を書いて再検討）
alter table public.lots
  add column if not exists brand text;

alter table public.lots drop constraint if exists lots_brand_values;
alter table public.lots add constraint lots_brand_values
  check (brand is null or brand in (
    'kano_gani', 'kobako_gani', 'noto_kanburi', 'noto_torigai', 'wajima_awabi', 'wajima_sazae'
  ));

-- 0001 は列単位の grant。足さないと、出品（insert）が拒否される。update は許さない（出品後に変えない）
grant insert (brand) on public.lots to anon, authenticated;
