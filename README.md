# fishtech-2026

Fish×Tech 2026（石川の海の幸×ハッカソン）のチームリポジトリ。DAY1（2026-10-31）で作るものを決め、DAY2（2026-12-12）で発表する。

## データ
- 使うデータ：[石川県水揚げ（fish）](https://ckan.opendata.pref.ishikawa.lg.jp/dataset/fish)（石川県漁協が公開。月次、2005 年 1 月〜）
- 元の Excel は `data/raw/` に置く。Git には入れない（`.gitignore` 済み）
- 1 行 = 年 × 地区 × 漁法 × 魚種。月ごとの数量（kg）と金額（円）が横に並ぶ。魚種名は半角カナ

## はじめかた
Python 3.12 以上を使う。環境は [uv](https://docs.astral.sh/uv/) で管理する。`pip` は使わない。

```bash
uv sync                                  # uv.lock のとおりに .venv を作る
uv run python scripts/fetch_data.py      # 最新の Excel を data/raw/ に取る
uv run python scripts/load.py            # 読み込んで年ごとの合計を出す
```

ライブラリを足すときは `uv add <名前>`、開発のときだけ使うものは `uv add --dev <名前>`。`pyproject.toml` と `uv.lock` を一緒にコミットする。

スプレッドシートで見たいときは、`data/raw/` の Excel をそのまま開けばよい。

## フォルダ
| 場所 | 中身 |
| --- | --- |
| `scripts/fetch_data.py` | 県のオープンデータ（CKAN）から最新の Excel を取る |
| `scripts/load.py` | Excel を読み、縦長の表（年・月・地区・漁法・魚種・数量・金額）に直す |
| `scripts/price_volume.py` | 水揚げ量と単価の関係を、全体の月別と魚種ごとの順位相関で見る（2022〜2025 年） |
| `data/raw/` | 元データ（Git 管理外） |
| `pyproject.toml`・`uv.lock` | 依存の宣言と、固定したバージョン |
