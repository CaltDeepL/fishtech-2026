-- 0001 → … → 0013 の順に流す。何度流しても同じ結果になる（冪等）。
-- 本番では、**アプリをマージ・デプロイしてから**このファイルを流す（0012 までと順序が逆）。
-- 0012 版のアプリは seller_icon を読むので、先に列を落とすと、一覧と魚のページの取得が失敗する。
-- このアプリは seller_icon を読まず、送りもしないので、列が残っていても動く

-- 出品者のプロフィール（#51）の「アイコン」をやめ、顔写真だけにする。0012 で足した seller_icon と、
-- その check 制約（許可キー、顔写真との排他）を落とす。0012 は流し終えた migration なので書き換えず、ここで落とす。
-- 注意：列を落とすと、入っていたアイコンの値は戻せない（0012 版のアプリで出品した行のアイコンは、この後は出なくなる）
alter table public.lots drop constraint if exists lots_seller_face_xor_icon;
alter table public.lots drop constraint if exists lots_seller_icon_values;
alter table public.lots drop column if exists seller_icon;
-- 列単位の insert 権限は、列と一緒になくなる
