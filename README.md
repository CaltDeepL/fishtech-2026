# fishtech-2026

Fish×Tech 2026（いしかわの海の幸×ハッカソン）に個人で参加して作るアプリのリポジトリ。DAY1（2026-10-31）で課題を聞き、DAY2（2026-12-12、豊洲市場 講堂）でピッチとプロダクトの体験会を行う。

## 作るもの
石川の少量・珍しい魚を、出荷前に買い手につなぐ仕組み。DAY1 の聞き取りで分かった「少量の魚はロットに乗らず、運送費に見合わない」「魚の情報が流通の途中で止まる」を、情報で埋める。

- **業者版（本体）**：産地仲買が少量の魚を出品する。値段は時間とともに下がり（競り下げ）、豊洲の仲卸・飲食店が欲しい値段で押さえる。買えるのは先着 1 人
- **消費者版**：魚の情報（産地・締め方・水揚げ時刻など）を見て「食べたい」を押す。押された数が業者版にリアルタイムで出る。購入・決済・配送はしない
- **データの使い方**：石川県の水揚げデータから、魚種 × 月の単価を出し、開始価格と下限価格の目安にする

## 今の状態（2026-11-13）
| 分野 | 状態 |
| --- | --- |
| 方針・設計 | 決定。技術構成は [ADR 0001](docs/adr/0001-supabase-for-shared-state.md) |
| データ | 取得・読み込み・量と単価の分析まで済み |
| アプリ | まだない。作業は Issue #4〜#15 に分けてある |
| 進み具合 | [Project「fishtech-2026 DAY2 ロードマップ」](https://github.com/users/CaltDeepL/projects/3)、マイルストーン「DAY2（12/12）」 |

12/5 に機能の追加をやめ、残りは DAY2 の準備にあてる。

## 技術構成（予定）
| 用途 | 使うもの |
| --- | --- |
| データの前処理 | Python ＋ pandas（uv で管理） |
| 画面 | Vite ＋ React ＋ TypeScript ＋ Tailwind CSS ＋ shadcn/ui |
| 共有データ・リアルタイム配信 | Supabase（Postgres ＋ Realtime） |
| 公開 | Vercel |
| 生成 AI | Claude API を Vercel Functions から呼ぶ |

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
```

ライブラリを足すときは `uv add <名前>`、開発のときだけ使うものは `uv add --dev <名前>`。`pyproject.toml` と `uv.lock` を一緒にコミットする。

スプレッドシートで見たいときは、`data/raw/` の Excel をそのまま開けばよい。

VS Code で開くと、推奨の拡張（`.vscode/extensions.json`）を入れるか聞かれる。保存すると、Python は Ruff、JS/TS は Prettier で整形される。

## フォルダ
| 場所 | 中身 |
| --- | --- |
| `scripts/fetch_data.py` | 県のオープンデータ（CKAN）から最新の Excel を取る |
| `scripts/load.py` | Excel を読み、縦長の表（年・月・地区・漁法・魚種・数量・金額）に直す |
| `scripts/price_volume.py` | 水揚げ量と単価の関係を、全体の月別と魚種ごとの順位相関で見る（2022〜2025 年）。同じコードを [Gist](https://gist.github.com/CaltDeepL/b3a58a270c5d1feadf009048e129e075) で公開している |
| `docs/adr/` | 設計判断の記録（ADR）。`0000-template.md` がテンプレート |
| `.vscode/` | 推奨の拡張と、保存時の整形の設定 |
| `data/raw/` | 元データ（Git 管理外） |
| `pyproject.toml`・`uv.lock` | 依存の宣言と、固定したバージョン |
| `scripts/build_prices.py` | 水揚げデータから、魚種 × 月の単価（2022〜2025 年の平均、円/kg）を `data/prices.json` に書く。数量が少ない組み合わせは入れない |
| `data/prices.json` | 上の出力。開始価格・下限価格の目安に使う（Git 管理。`data/raw/` とは別） |

## 単価 JSON の形（`data/prices.json`）
魚種 → 月 の入れ子。JSON に無い魚種・月は「目安なし」として扱う。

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
