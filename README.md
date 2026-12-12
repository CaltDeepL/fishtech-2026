# fishtech-2026

Fish×Tech 2026（いしかわの海の幸×ハッカソン）に個人で参加して作るアプリのリポジトリ。DAY1（2026-10-31）で課題を聞き、DAY2（2026-12-12、豊洲市場 講堂）でピッチとプロダクトの体験会を行う。

## 作るもの
石川の少量・珍しい魚を、出荷前に買い手につなぐ仕組み。DAY1 の聞き取りで分かった「少量の魚はロットに乗らず、運送費に見合わない」「魚の情報が流通の途中で止まる」を、情報で埋める。

- **業者版（本体）**：産地仲買が少量の魚を出品する。値段は時間とともに下がり（競り下げ）、豊洲の仲卸・飲食店が欲しい値段で押さえる。競りで買えるのは先着 1 人
- **消費者版**：魚の情報（産地・締め方・水揚げ時刻など）を見て「食べたい」を押す。押された数が業者版にリアルタイムで出る。購入できるのは、競りが終わって売れ残った魚を、終了後 30 分のあいだ下限価格で買う場合だけ（[ADR 0005](docs/adr/0005-consumer-buys-unsold.md)）。売れ残りは出品者が決めた数（1〜10）に小分けされ、先着で、1 人が何個でもまとめて買える（[ADR 0006](docs/adr/0006-portions.md)・[ADR 0007](docs/adr/0007-multi-buy-and-portions-range.md)）。決済・配送はしない（送料は目安を出すだけ）
- **データの使い方**：石川県の水揚げデータから、魚種 × 月の単価を出し、開始価格と下限価格の目安にする

## 今の状態（2026-11-27）
| 分野 | 状態 |
| --- | --- |
| 方針・設計 | 決定。技術構成は [ADR 0001](docs/adr/0001-supabase-for-shared-state.md)。その後の判断は `docs/adr/` の 0002〜0009 |
| データ | 取得・読み込み・量と単価の分析、単価 JSON（`data/prices.json`）まで済み。Supabase のテーブルと権限（`supabase/migrations/` の 0001〜0018）も用意した。出品は購入できる時間が終わって 7 日で自動で消える（[ADR 0008](docs/adr/0008-retention.md)） |
| アプリ（業者版） | 出品（説明文・写真・小分けの数 1〜10・送料の負担者）、開始価格と下限価格の提案、競り下げの一覧と先着 1 人の購入、手取りと送料の目安、需給ボード、今日の成果のサマリ、出品者プロフィール・ブランドのバッジ、「食べたい」の件数と理由 |

| アプリ（消費者版） | 魚の一覧・検索と、魚の情報ページ（`/?lot=<lots の id>`）。水揚げからの時間と旬・めずらしさのバッジ、魚の量（kg）と 100g あたりの目安、「食べたい」（理由のスタンプ付き）と、押した魚の港・売れ先の一覧、売れ残りの小分けの購入（終了後 30 分、まとめ買い可。一覧の上のプルダウンで「売れ残りで買える魚」をまとめて見られる）、質問欄（ワンタップの候補つき。答えは DB の情報と、魚の一般的なことの Web 検索から。`web/api/ask.ts`） |
| 共通 | 他の端末の出品・購入・「食べたい」を 1 秒以内に反映（Realtime）。スマホ・タブレット・PC の幅に対応。設定画面（屋号・名前・届け先の地域・プロフィール。履歴の欄は見た目だけ）。[Vercel で公開](https://fishtech-2026-iota.vercel.app/)済み |

| 未着手・途中 | #14 人に触ってもらって直す、#15 DAY2 の準備、#28 買った店名の公開（買う側が選ぶ） |
| 進み具合 | [Project「fishtech-2026 DAY2 ロードマップ」](https://github.com/users/CaltDeepL/projects/3)、マイルストーン「DAY2（12/12）」 |

機能の追加は 12/8 までで、残りは DAY2 の準備にあてる（[ADR 0005](docs/adr/0005-consumer-buys-unsold.md) 以降の前提。Issue #15 の目安は 12/5）。

## 技術構成
| 用途 | 使うもの |
| --- | --- |
| データの前処理 | Python ＋ pandas（uv で管理） |
| 画面 | Vite ＋ React ＋ TypeScript ＋ Tailwind CSS ＋ shadcn/ui |
| 共有データ・リアルタイム配信 | Supabase（Postgres ＋ Realtime） |
| 公開 | Vercel |
| 生成 AI | Claude Haiku 5.5（主）・Gemini・Groq（予備）を Vercel Functions から呼ぶ。選んだ理由は [ADR 0002](docs/adr/0002-llm-provider.md) |

選んだ理由と、見直す条件は [ADR 0001](docs/adr/0001-supabase-for-shared-state.md) に書いてある。

## データ
- 使うデータ：[石川県水揚げ（fish）](https://ckan.opendata.pref.ishikawa.lg.jp/dataset/fish)（石川県漁協が公開。月次、2005 年 1 月〜。2026.9.30 版の中身は 2026 年 8 月まで）
- 元の Excel は `data/raw/` に置く。Git には入れない（`.gitignore` 済み）
- 1 行 = 年 × 地区 × 漁法 × 魚種。月ごとの数量（kg）と金額（円）が横に並ぶ。魚種名は半角カナ（`load.py` で全角に直す）

## はじめかた
Python 3.12 以上を使う。環境は [uv](https://docs.astral.sh/uv/) で管理する。`pip` は使わない。

```bash
uv sync                                  # uv.lock のとおりに .venv を作る
uv run python scripts/fetch_data.py      # 最新の Excel を data/raw/ に取る
uv run python scripts/load.py            # 読み込んで年ごとの合計を出す
uv run python scripts/build_prices.py    # 魚種 × 月の単価を data/prices.json に書く
uv run python scripts/price_volume.py    # 水揚げ量と単価の関係を見る
uv run pytest                            # 単価 JSON の生成と、2 つの JSON の一致を確かめる
scripts/test_db.sh                       # DB の権限のテスト（Docker が動いていること）
```

ライブラリを足すときは `uv add <名前>`、開発のときだけ使うものは `uv add --dev <名前>`。`pyproject.toml` と `uv.lock` を一緒にコミットする。

スプレッドシートで見たいときは、`data/raw/` の Excel をそのまま開けばよい。

VS Code で開くと、推奨の拡張（`.vscode/extensions.json`）を入れるか聞かれる。保存すると、Python は Ruff、JS/TS は Prettier で整形される。

### 画面（`web/`）
Node 22.12 以上（22 系か 24 系）と npm を使う。画面の依存は `web/` の中で完結していて、Python 側（uv）とは別。

```bash
cd web
npm ci                        # package-lock.json のとおりに入れる
npm run dev                   # 開発サーバー（http://localhost:5173）
npm run dev -- --host         # 同じ Wi-Fi のスマホから開くとき。表示された Network の URL を使う
npm run lint                  # oxlint
npm test                      # Vitest（1 回だけ実行）
npm run build                 # 型チェック（tsc）＋ビルド。出力は web/dist/
```

環境変数は `web/.env.example` を `web/.env.local` に写して埋める（Git に上げない）。Vite は `VITE_` で始まる名前だけをブラウザに渡す。**`VITE_` 付きの値はビルドした JS に埋め込まれ、誰でも見える**。入れてよいのは Supabase の URL と anon key まで。`service_role` キーは入れない。値を変えたら、ビルドし直す（Vercel なら再デプロイ）。

### Vercel で公開する
GitHub のリポジトリを Vercel に取り込む（Add New → Project）。**設定を次のとおりに直す**。既定のままだと、ルートの `pyproject.toml` を見て Python と誤判定され、失敗する。

| 項目 | 値 |
| --- | --- |
| Root Directory | `web` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | 既定（空のまま） |
| Node.js Version | 22.x か 24.x（初回デプロイのログで実際のバージョンを確かめる） |
| Environment Variables | `web/.env.example` の値を Production と Preview に入れる。`VITE_SUPABASE_URL`・`VITE_SUPABASE_ANON_KEY`（ブラウザに出る）と、質問欄用の `ANTHROPIC_API_KEY` など（Functions だけが読む） |

`main` にマージすると本番が、PR のブランチを push すると確認用（Preview）の URL が更新される。Preview は Vercel へのログインを求められることがあるので、スマホでの確認は本番の URL で行う。

本番の URL：<https://fishtech-2026-iota.vercel.app/>（`.vercel.app` の名前は Vercel が付けたもの）

## フォルダ
| 場所 | 中身 |
| --- | --- |
| `scripts/fetch_data.py` | 県のオープンデータ（CKAN）から最新の Excel を取る |
| `scripts/load.py` | Excel を読み、縦長の表（年・月・地区・漁法・魚種・数量・金額）に直す |
| `scripts/price_volume.py` | 水揚げ量と単価の関係を、全体の月別と魚種ごとの順位相関で見る（2022〜2025 年）。同じコードを [Gist](https://gist.github.com/CaltDeepL/b3a58a270c5d1feadf009048e129e075) で公開している |
| `docs/adr/` | 設計判断の記録（ADR）。`0000-template.md` がテンプレート |
| `docs/brand-badge-allowlist.md` | ブランドのバッジの許可リストの調査メモ（#62） |
| `.vscode/` | 推奨の拡張と、保存時の整形の設定 |
| `data/raw/` | 元データ（Git 管理外） |
| `pyproject.toml`・`uv.lock` | 依存の宣言と、固定したバージョン |
| `scripts/build_prices.py` | 水揚げデータから、魚種 × 月の単価（2022〜2025 年の平均、円/kg）を `data/prices.json` に書く。数量が少ない組み合わせは入れない |
| `data/prices.json` | 上の出力。開始価格・下限価格の目安に使う（Git 管理。`data/raw/` とは別）。画面用に同じ内容を `web/src/data/prices.json` にも置く（下記） |
| `web/` | 画面（Vite ＋ React ＋ TypeScript ＋ Tailwind CSS ＋ shadcn/ui）。Vercel の Root Directory。環境変数の雛形は `web/.env.example` |
| `web/src/` | 画面のコード。`components/` が画面の部品、`lib/` が競り下げ・小分け・送料・バッジなどの計算と Supabase の読み書き（それぞれ `*.test.ts(x)` が隣にある）。`App.tsx` が業者版、`Root.tsx` が入口・消費者版・設定画面・魚のページの振り分け |
| `web/api/` | Vercel Functions。`ask.ts` が購入者向けの対話（#32）。LLM のキーはここだけが読む（`web/.env.example` の下半分） |
| `supabase/tests/`・`scripts/test_db.sh` | DB の権限（policy）のテスト。使い捨ての Postgres（Docker）に migration を流し、anon ロールで購入の境界（終了ちょうど・30 分ちょうど・小分けのまとめ買い・業者の購入の値段を DB が決めること など）を確かめる。`scripts/test_db.sh` で流す（Docker が動いていること） |
| `supabase/seed/photos/`・`scripts/upload_demo_photos.sh` | 見本の魚の写真と出品者の顔写真（フリー素材。出典は `CREDITS.md`）と、それを本番の Storage に上げるスクリプト（`web/.env.local` の anon キーで置く。demo.sql より先に 1 回流す） |
| `supabase/seed/demo.sql` | Touch!（体験会）用の見本の出品 12 件と「食べたい」。本番の SQL Editor に貼って流す。時刻は流した瞬間から決まり、流し直すと見本（id が `de3a0000-` で始まる行）だけを作り直す |
| `supabase/migrations/` | Supabase のテーブルと権限（RLS）の SQL。`0001_init.sql` → `0002_decline_sec.sql`（下限価格まで下がり切るまでの秒数）→ `0003_buy_window.sql`（購入できるのを競り中の行だけにする）→ `0004_lot_seller.sql`（出品者）→ `0005_wants_device.sql`（「食べたい」の端末 ID と重複防止）→ `0006_lots_description.sql`（説明文）→ `0007_shipping_payer.sql`（送料の負担者）→ `0008_lot_photo.sql`（写真の列と Storage のバケット。[ADR 0004](docs/adr/0004-photo-storage.md)） → `0009_buyer_region.sql`（買い手の届け先の地域。#48）→ `0010_consumer_buy.sql`（売れ残りを消費者が買える。`buyer_kind` と policy。[ADR 0005](docs/adr/0005-consumer-buys-unsold.md)）→ `0011_want_reason.sql`（「食べたい」の理由のスタンプ。`wants.reason` と check 制約。#50）→ `0012_seller_profile.sql`（出品者のプロフィール。`seller_boat`・`seller_method`・`seller_note`・`seller_face_url`・`seller_icon` と check 制約。#51）→ `0013_drop_seller_icon.sql`（アイコンをやめ、`seller_icon` を落とす。#51）→ `0014_brand.sql`（出品者が選ぶブランド。`lots.brand` と、許可リストの check 制約。#62）→ `0015_lot_portions.sql`（売れ残りの小分け。`lots.portions` と `lot_portions` 表、消費者の購入を小分けの行へ寄せる。[ADR 0006](docs/adr/0006-portions.md)。#66）→ `0016_portions_range.sql`（分ける数を 1・2・4 から 1〜10 の整数へ。消費者のまとめ買いに合わせた。[ADR 0007](docs/adr/0007-multi-buy-and-portions-range.md)）→ `0017_purge_old_lots.sql`（購入窓が終わって 7 日たった出品を消す `purge_old_lots()` と、pg_cron での毎日 1 回の登録。本番では先に pg_cron を有効にする。[ADR 0008](docs/adr/0008-retention.md)）→ `0018_buy_price.sql`（業者の購入の値段と時刻を、トリガーが DB の now() で決め直す。画面が送った値は使わない。[ADR 0009](docs/adr/0009-buy-price-by-db.md)）の順に流す |

## 単価 JSON の形（`data/prices.json`）
魚種 → 月 の入れ子。JSON に無い魚種・月は「目安なし」として扱う。

画面（Vercel の Root Directory は `web`）は `data/` を読めないので、同じ内容を `web/src/data/prices.json` にコピーしている。`uv run python scripts/build_prices.py` は両方に書き出し、`uv run pytest` が 2 つの一致を確かめる。手で片方だけ直さない。

```json
{
  "meta": {
    "period": [2022, 2025],
    "unit": "円/kg",
    "method": "金額合計 ÷ 数量合計（数量加重平均）",
    "min_total_kg": 100,
    "min_years": 2,
    "source": "石川県水揚げ（fish）",
    "source_file": "fish_latest.xlsx"
  },
  "prices": {
    "マイワシ": {
      "3": { "yen_per_kg": 47, "total_kg": 21854817.2, "years": 4 }
    }
  }
}
```

| 項目 | 意味 |
| --- | --- |
| `yen_per_kg` | 期間内の金額合計 ÷ 数量合計（円/kg、四捨五入） |
| `total_kg` | 期間内の数量の合計（kg）。当てになる度合いの目安 |
| `years` | その月に水揚げがあった年の数（2〜4。`min_years` 未満の組み合わせは入れない） |

- 魚種名は NFKC で正規化したもの（半角カナは全角、括弧・英数字は半角。例：`ギョルイ(魚類)`）。月は `"1"`〜`"12"` の文字列
- 数量が 0 以下、金額が 0 以下の行は使わない
- 期間内の合計が `min_total_kg` 未満、または水揚げが `min_years` 年未満の組み合わせは入れない

## 進め方
1. Issue に「目的」「完了条件」を書く
2. ブランチを切る（例：`feat/task-05-prices-json`）
3. PR を作る。本文に `Closes #番号` と、確かめたコマンドと結果を書く
4. レビューのあと、人がマージする。`main` に直接 push しない

設計で迷ったことは `docs/adr/` に ADR として残す。秘密情報（API キーなど）は `.env` に入れ、Git には上げない。
