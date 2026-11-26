"""魚種 × 月の単価（2022〜2025 年の平均、円/kg）を JSON にする。

単価は「金額の合計 ÷ 数量の合計」（数量で重みを付けた平均）。
数量が少なく当てにならない組み合わせは、JSON に入れない（JSON に無い = 目安なし）。

使い方: uv run python scripts/build_prices.py [Excel のパス]（省略時は data/raw/ の最新の .xlsx）
"""

import json
import sys
from pathlib import Path

import pandas as pd

from load import RAW_DIR, load
from price_volume import YEARS

OUT_PATH = RAW_DIR.parent / "prices.json"
# 画面（Vercel の Root Directory は web）が読めるよう、同じ内容を web/src/data/ にも置く。
# 2 つが食い違わないよう、書き出しは必ず両方に行う（tests/test_build_prices.py が一致を見張る）
WEB_COPY_PATH = RAW_DIR.parent.parent / "web" / "src" / "data" / "prices.json"
OUT_PATHS = [OUT_PATH, WEB_COPY_PATH]
# 少量・珍しい魚が対象なので、しきい値は緩めにした（500kg にすると、さらに 122 組が外れる）
MIN_TOTAL_KG = 100  # 4 年合計の数量（kg）がこれ未満の組み合わせは外す
MIN_YEARS = 2  # 水揚げがあった年がこれ未満の組み合わせは外す


def build_prices(
    long: pd.DataFrame,
    years=YEARS,
    min_total_kg: float = MIN_TOTAL_KG,
    min_years: int = MIN_YEARS,
) -> dict:
    """魚種 → 月 → {単価, 合計数量, 水揚げ年数} の入れ子の辞書を返す。"""
    # 数量・金額のどちらかが 0 以下の行は、分子と分母がずれるので使わない
    d = long[long["年"].isin(years) & (long["数量"] > 0) & (long["金額"] > 0)]
    g = (
        d.groupby(["銘柄名", "月"])
        .agg(数量=("数量", "sum"), 金額=("金額", "sum"), 年数=("年", "nunique"))
        .reset_index()
    )
    g = g[(g["数量"] >= min_total_kg) & (g["年数"] >= min_years)]

    prices: dict = {}
    for r in g.sort_values(["銘柄名", "月"]).to_dict("records"):
        prices.setdefault(r["銘柄名"], {})[str(r["月"])] = {
            "yen_per_kg": round(r["金額"] / r["数量"]),
            "total_kg": round(r["数量"], 1),
            "years": int(r["年数"]),
        }
    return prices


def main() -> None:
    path = (
        Path(sys.argv[1])
        if len(sys.argv) > 1
        else max(RAW_DIR.glob("*.xlsx"), key=lambda p: p.stat().st_mtime)
    )
    prices = build_prices(load(path))
    out = {
        "meta": {
            "period": [min(YEARS), max(YEARS)],
            "unit": "円/kg",
            "method": "金額合計 ÷ 数量合計（数量加重平均）",
            "min_total_kg": MIN_TOTAL_KG,
            "min_years": MIN_YEARS,
            "source": "石川県水揚げ（fish）",
            "source_file": path.name,
        },
        "prices": prices,
    }
    text = json.dumps(out, ensure_ascii=False, indent=2) + "\n"
    for out_path in OUT_PATHS:
        out_path.write_text(text, encoding="utf-8")
    n = sum(len(v) for v in prices.values())
    print(f"{OUT_PATH.name}: {len(prices)} 種、{n} 組（{path.name}）")
    for out_path in OUT_PATHS:
        print(f"  → {out_path.relative_to(OUT_PATH.parent.parent)}")


if __name__ == "__main__":
    main()
