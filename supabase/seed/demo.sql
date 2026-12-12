-- Touch!（DAY2 の体験会）用の見本の出品。Supabase のダッシュボードの SQL Editor に貼って、まるごと流す。
-- 時刻はすべて流した瞬間の now() から決まる。**流し直すと、見本を消して作り直す**（体験の合間のリセットに使う）。
-- 見本の行は id が 'de3a0000-' で始まる。来た人が見本に押した「食べたい」・小分けの購入も一緒に消える（on delete cascade）。
-- 見本以外の出品（その場で出品したもの）には触れない。
--
-- 流したあとの状態（業者版のタブ／消費者版の見え方）：
--   競り中   01 ノドグロ・02 ブリ（天然能登寒ぶり）     … 開始から 15・25 分。あと 95・105 分続く。値段がゆっくり下がる
--   待機中   03 香箱ガニ・04 ナメラバチメ・05 アンコウ … 20・45・90 分後に始まる
--   終了     06 アマエビ・07 アカアマダイ・08 ガスエビ … 今朝、豊洲・金沢・大阪の業者が競りで買った（売れ先が消費者版に出る）
--            09 ヒラメ・10 カサゴ                     … 5 分前に売れ残り。あと 25 分、消費者版で小分けを下限価格で買える
--            11 ウマヅラハギ                          … 売れ残り、買える時間も終わった
--            12 ハタハタ                              … 売れ残りの小分け 4 つが、消費者に全部売れた
--   「食べたい」は全部で 50 件ほど（理由のスタンプつき）。今日の成果のサマリにも出る（created_at が今日）
--
-- 注意
--   * 09・10 の「売れ残りを買える」は 25 分で閉じる。見せる直前に流し直す
--   * 値段は data/prices.json の 12 月の単価 × 量 × 1.3（開始）・0.8（下限）。画面の提案（web/src/lib/suggest.ts）と同じ。香箱ガニは単価が無いので手で決めた
--   * 出品者・買い手の名前は架空
--   * 写真：魚 11 枚（08 ガスエビは無し）と出品者の顔 5 枚（珠洲・岬丸は無し）。**先に scripts/upload_demo_photos.sh で
--     supabase/seed/photos/ を本番の Storage（lot-photos）に上げておく**（上げないと、写真の枠が空のまま出る）。
--     photo_url は自分の Storage の URL しか入らない（0008）ので、下の 3-b. の photo_base は本番の VITE_SUPABASE_URL と同じにする。
--     出典は supabase/seed/photos/CREDITS.md。CC BY・CC BY-SA の写真は、説明文の末尾に作者とライセンスを出す
--   * 管理者（postgres）として流すので、購入の値段は 0018 のトリガーに上書きされない。値段は currentPrice と同じ式でここで計算する
--   * 見本を消すだけなら、下の 1. だけを流す

begin;

-- 1. 前の見本を消す（「食べたい」と小分けは cascade で消える）
delete from public.lots where id::text like 'de3a0000-%';

-- 2. 出品。off_start = 開始までの分（負なら開始から何分たったか）
with base as (
  select now() as n
), src (no, species, amount_kg, method, origin, start_price, floor_price,
        off_start, dur_min, dec_min, portions, shipping_payer, brand,
        seller, seller_boat, seller_method, seller_note, description, landed_h) as (
  values
  -- 競り中
  (1, 'ノドグロ', 2.4, '神経締め', '石川県輪島市', 25468, 15673, -15, 120, 90, 4, 'seller', null,
   '輪島・朝凪丸', '第八朝凪丸', '一本釣りで、上がってすぐ神経締め', '脂ののりは今季いちばん。刺身でぜひ',
   '輪島沖の一本釣り。4 尾、1 尾 600g 前後。上がってすぐ神経締めにし、血抜きしています。', 5),
  (2, 'ブリ', 8.5, '活け締め', '石川県鳳珠郡能登町', 17415, 10717, -25, 130, 100, 4, 'seller', 'noto_kanburi',
   '能登町・灯台水産', '灯台丸', '定置網。網から上げて船上で活け締め', '寒ぶりの走り。身が締まっています',
   '能登町の定置網で今朝揚がった寒ぶり 1 本。船の上で活け締め、氷水で冷やしてあります。', 6),
  -- 待機中
  (3, '香箱ガニ', 1.5, 'その他', '石川県金沢市', 9000, 6000, 20, 30, 15, 5, 'buyer', 'kobako_gani',
   '金沢港・浜の市', null, null, '内子・外子がしっかり。5 杯です',
   '金沢港の底びき網。5 杯（1 杯 300g 前後）。ゆでずに生のまま出します。', 4),
  (4, 'ナメラバチメ', 1.8, '活け締め', '石川県七尾市', 5382, 3312, 45, 30, 15, 3, 'seller', null,
   '七尾・潮風水産', '潮風丸', '刺し網。生け簀で落ち着かせてから締める', '県の「ふるさとの魚」。量が少ないので小口で',
   '七尾湾の刺し網で揚がったナメラバチメ（キジハタ）3 尾。生け簀で休ませてから活け締め。', 3),
  (5, 'アンコウ', 4.0, '野締め', '石川県輪島市', 6505, 4003, 90, 30, 15, 4, 'buyer', null,
   '輪島・朝凪丸', '第八朝凪丸', '一本釣りで、上がってすぐ神経締め', '肝が大きい個体です。鍋に',
   '輪島沖の底びき網に入ったアンコウ 1 尾、4kg。肝が大きく、鍋向きです。', 7),
  -- 終了：業者が競りで買った
  (6, 'アマエビ', 3.0, '氷締め', '石川県金沢市', 10230, 6295, -180, 30, 20, 4, 'seller', null,
   '金沢港・浜の市', null, null, '子持ちが多めです',
   '金沢港の底びき網。3kg、子持ちが多め。揚げてすぐ氷締め。', 9),
  (7, 'アカアマダイ', 1.2, '神経締め', '石川県輪島市', 5691, 3502, -150, 30, 20, 2, 'seller', null,
   '輪島・朝凪丸', '第八朝凪丸', '一本釣りで、上がってすぐ神経締め', '昆布締めや焼き物に',
   '輪島沖の一本釣りのアカアマダイ 2 尾。神経締め。', 8),
  (8, 'ガスエビ', 2.0, '氷締め', '石川県加賀市', 2805, 1726, -120, 30, 15, 4, 'buyer', null,
   '加賀・橋立丸', '橋立丸', '底びき網。船上で選別して氷締め', '足が早いので、地元以外にはなかなか出ません',
   '加賀沖の底びき網で揚がったガスエビ（トゲザコエビ）2kg。甘みはアマエビより強い。', 7),
  -- 終了：売れ残り、いま消費者が小分けを買える（終了から 5 分）
  (9, 'ヒラメ', 2.2, '活け締め', '石川県七尾市', 6089, 3747, -35, 30, 15, 4, 'seller', null,
   '七尾・潮風水産', '潮風丸', '刺し網。生け簀で落ち着かせてから締める', '身が厚く、えんがわも取れます',
   '七尾湾の刺し網のヒラメ 1 枚、2.2kg。活け締め。', 4),
  (10, 'カサゴ', 1.0, '野締め', '石川県珠洲市', 1331, 819, -35, 30, 15, 2, 'buyer', null,
   '珠洲・岬丸', '岬丸', '刺し網。数が少ないので小口で出す', '煮付けにすると絶品です',
   '珠洲の刺し網に入ったカサゴ 5 尾、合わせて 1kg。', 5),
  -- 終了：売れ残り、買える時間も終わった
  (11, 'ウマヅラハギ', 1.5, '氷締め', '石川県鳳珠郡能登町', 1357, 835, -240, 30, 15, 3, 'seller', null,
   '能登町・灯台水産', '灯台丸', '定置網。網から上げて船上で活け締め', '肝和えに',
   '能登町の定置網のウマヅラハギ 4 尾。肝が大きい時期です。', 10),
  -- 終了：売れ残りの小分けが、消費者に全部売れた
  (12, 'ハタハタ', 2.0, '氷締め', '石川県加賀市', 3375, 2077, -200, 30, 15, 4, 'seller', null,
   '加賀・橋立丸', '橋立丸', '底びき網。船上で選別して氷締め', '塩焼き・干物に',
   '加賀沖の底びき網のハタハタ 2kg（25 尾ほど）。', 9)
)
insert into public.lots (id, species, amount_kg, method, origin, landed_at, start_price, floor_price,
                         starts_at, duration_sec, decline_sec, portions, shipping_payer, brand,
                         seller, seller_boat, seller_method, seller_note, description, created_at)
select ('de3a0000-0000-4000-8000-' || lpad(s.no::text, 12, '0'))::uuid,
       s.species, s.amount_kg, s.method, s.origin,
       b.n + make_interval(mins => least(s.off_start, 0)) - make_interval(hours => s.landed_h),
       s.start_price, s.floor_price,
       b.n + make_interval(mins => s.off_start),
       s.dur_min * 60, s.dec_min * 60, s.portions, s.shipping_payer, s.brand,
       s.seller, s.seller_boat, s.seller_method, s.seller_note, s.description,
       -- 出品した時刻：開始の 10 分前（ただし今より後にはしない）。今日の成果に数えるため、日付をまたがせない
       greatest(least(b.n + make_interval(mins => s.off_start - 10), b.n), date_trunc('day', b.n at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')
from src s cross join base b;

-- 3. 小分けの行（出品のあとに画面が作るのと同じ。番号 1〜portions）
insert into public.lot_portions (lot_id, no)
select l.id, g.no
from public.lots l
cross join lateral generate_series(1, l.portions) as g(no)
where l.id::text like 'de3a0000-%';

-- 3-b. 写真。ファイル名は supabase/seed/photos/ と同じ（魚 = de3a0000-0000-4000-8001-<見本の番号>、顔 = …-8002-<出品者の番号>）。
-- 説明文の末尾に、写真の作者とライセンスを足す（CC BY・CC BY-SA の表示）。顔写真（Pexels）は表示が要らないので足さない
with cfg as (
  select 'https://cqecqoukpawzzorkwyrr.supabase.co/storage/v1/object/public/lot-photos/' as photo_base
), fish (no, credit) as (
  values
  (1,  'Totti / CC BY-SA 4.0'),
  (2,  'くろふね / CC BY 4.0'),
  (3,  'Togabi / CC BY-SA 4.0'),
  (4,  'りなべる / CC BY 4.0'),
  (5,  'wakanmuri / CC BY 2.0'),
  (6,  'ひでわく / CC BY-SA 2.1 JP'),
  (7,  'Totti / CC BY-SA 4.0'),
  (9,  'Vmenkov / CC BY-SA 3.0'),
  (10, 'Totti / CC BY-SA 4.0'),
  (11, 'ARandomName123 / CC BY-SA 4.0'),
  (12, 'でんぜろ / CC BY 2.1 JP')
), face (seller, no) as (
  values ('輪島・朝凪丸', 1), ('能登町・灯台水産', 2), ('金沢港・浜の市', 3), ('七尾・潮風水産', 4), ('加賀・橋立丸', 5)
)
update public.lots l
   set photo_url = case when f.no is null then null
                        else c.photo_base || 'de3a0000-0000-4000-8001-' || lpad(f.no::text, 12, '0') || '.jpg' end,
       description = case when f.no is null then l.description
                          else l.description || '（写真：' || f.credit || '、Wikimedia Commons）' end,
       seller_face_url = case when fc.no is null then null
                              else c.photo_base || 'de3a0000-0000-4000-8002-' || lpad(fc.no::text, 12, '0') || '.jpg' end
  from cfg c, public.lots l2
  left join fish f on l2.id = ('de3a0000-0000-4000-8000-' || lpad(f.no::text, 12, '0'))::uuid
  left join face fc on fc.seller = l2.seller
 where l.id = l2.id and l.id::text like 'de3a0000-%';

-- 4. 業者が競りで買った（06〜08）。値段は買った時刻の currentPrice（0018 と同じ式）
update public.lots l
   set buyer = v.buyer, buyer_region = v.region, buyer_kind = 'business',
       sold_at = l.starts_at + make_interval(mins => v.after_min),
       sold_price = greatest(l.floor_price, least(l.start_price,
         round(l.start_price - (l.start_price - l.floor_price) * (v.after_min * 60.0) / l.decline_sec)))::integer
  from (values
    (6, '豊洲・やまぶき仲卸', '関東', 9),
    (7, '金沢・割烹しおさい', '北陸', 14),
    (8, '大阪・魚料理なぎさ', '関西', 6)
  ) as v(no, buyer, region, after_min)
 where l.id = ('de3a0000-0000-4000-8000-' || lpad(v.no::text, 12, '0'))::uuid;

-- 5. 消費者が小分けを買った。09 ヒラメは 4 つのうち 1 つ、12 ハタハタは 4 つ全部
update public.lot_portions p
   set buyer = v.buyer, buyer_region = v.region,
       sold_price = ceil(l.floor_price::numeric / l.portions)::integer,
       sold_at = l.starts_at + make_interval(secs => l.duration_sec) + make_interval(mins => v.after_min)
  from public.lots l,
       (values
         (9, 1, 'みなと', '関東', 2),
         (12, 1, 'ゆき', '北陸', 3),
         (12, 2, 'たけし', '関西', 7),
         (12, 3, 'はる', '関東', 12),
         (12, 4, 'こう', '中部', 20)
       ) as v(lot_no, no, buyer, region, after_min)
 where l.id = ('de3a0000-0000-4000-8000-' || lpad(v.lot_no::text, 12, '0'))::uuid
   and p.lot_id = l.id and p.no = v.no;

-- 6. 「食べたい」。件数と、理由の並び（sashimi=刺身 grill=焼き simmer=煮付け fry=揚げ other=そのほか。null=理由なし）
insert into public.wants (lot_id, device_id, reason, created_at)
select l.id, gen_random_uuid(),
       v.reasons[1 + (g.i - 1) % array_length(v.reasons, 1)],
       -- 出品から今までのあいだに散らす
       l.created_at + (now() - l.created_at) * (g.i::numeric / (v.cnt + 1))
from (values
  (1, 9,  array['sashimi', 'sashimi', 'grill', 'sashimi', null]),
  (2, 7,  array['sashimi', 'simmer', 'grill', 'sashimi']),
  (3, 6,  array['other', 'other', null]),
  (4, 3,  array['sashimi', 'simmer']),
  (5, 2,  array['other']),
  (6, 5,  array['sashimi', 'fry', 'sashimi']),
  (7, 4,  array['grill', 'other']),
  (8, 3,  array['sashimi', 'fry']),
  (9, 6,  array['sashimi', 'fry', 'other', 'sashimi']),
  (10, 2, array['simmer']),
  (11, 1, array['other']),
  (12, 4, array['grill', 'grill', 'other'])
) as v(lot_no, cnt, reasons)
join public.lots l on l.id = ('de3a0000-0000-4000-8000-' || lpad(v.lot_no::text, 12, '0'))::uuid
cross join lateral generate_series(1, v.cnt) as g(i);

commit;

-- 確かめ（流したあとに表示される）：見本の状態の一覧
select right(l.id::text, 2) as no, l.species,
       case
         when l.sold_at is not null then '売れた（業者）'
         when now() < l.starts_at then '待機中'
         when now() < l.starts_at + make_interval(secs => l.duration_sec) then '競り中'
         when not exists (select 1 from public.lot_portions p where p.lot_id = l.id and p.sold_at is null) then '売れた（小分け）'
         when now() < l.starts_at + make_interval(secs => l.duration_sec) + interval '30 minutes' then '売れ残り：いま買える'
         else '売れ残り：終わり'
       end as 状態,
       (select count(*) from public.wants w where w.lot_id = l.id) as 食べたい,
       (select count(*) filter (where p.sold_at is null) || ' / ' || count(*)
          from public.lot_portions p where p.lot_id = l.id) as 小分けの残り
from public.lots l
where l.id::text like 'de3a0000-%'
order by l.id;
