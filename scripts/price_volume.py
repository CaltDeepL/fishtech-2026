"""水揚げ量と単価の関係を、全体と魚種ごとに分けて見る。

全体の月別単価は魚種の構成で動く（3 月は安いイワシ、12 月は高いブリ・カニが多い）。
そこで、同じ魚種の中で「量が多い月ほど単価が高いか」を順位相関で確かめる。

使い方: uv run python scripts/price_volume.py [Excel のパス]（省略時は data/raw/ の最新の .xlsx）
"""

import sys
from pathlib import Path

import pandas as pd

from load import RAW_DIR, load

YEARS = range(2022, 2026)  # 2022〜2025 年。2026 年は 8 月までしかないので外す
MIN_TONS_PER_YEAR = 100  # 魚種ごとの分析に入れる最低の年平均数量（t）
MIN_MONTHS = 24  # 48 か月のうち、水揚げがあった月がこれ未満の魚種は外す


def monthly_overall(long: pd.DataFrame) -> pd.DataFrame:
    """月ごとの全体の数量（年平均 t）と単価（4 年分の金額合計 ÷ 数量合計、円/kg）。"""
    m = long.groupby("月")[["数量", "金額"]].sum()
    return pd.DataFrame(
        {
            "数量(t/年)": (m["数量"] / len(YEARS) / 1e3).round(0),
            "単価(円/kg)": (m["金額"] / m["数量"]).round(0),
        }
    )


def month_mix(long: pd.DataFrame, month: int, top: int = 5) -> pd.DataFrame:
    """その月の数量の上位の魚種と、数量の割合・単価。"""
    m = long[long["月"] == month].groupby("銘柄名")[["数量", "金額"]].sum()
    m["数量の割合(%)"] = (m["数量"] / m["数量"].sum() * 100).round(1)
    m["単価(円/kg)"] = (m["金額"] / m["数量"]).round(0)
    return m.sort_values("数量", ascending=False).head(top)[
        ["数量の割合(%)", "単価(円/kg)"]
    ]


def within_species(long: pd.DataFrame) -> pd.DataFrame:
    """魚種ごとに、年月ごとの数量と単価の順位相関（Spearman）を求める。

    負なら「量が多い月ほど安い」、正なら「量が多い月ほど高い」。
    """
    ym = long.groupby(["銘柄名", "年", "月"])[["数量", "金額"]].sum().reset_index()
    ym = ym[ym["数量"] > 0]
    ym["単価"] = ym["金額"] / ym["数量"]

    rows = []
    for name, g in ym.groupby("銘柄名"):
        tons_per_year = g["数量"].sum() / len(YEARS) / 1e3
        if tons_per_year < MIN_TONS_PER_YEAR or len(g) < MIN_MONTHS:
            continue
        rows.append(
            {
                "銘柄名": name,
                "月数": len(g),
                "数量(t/年)": round(tons_per_year),
                "金額(億円/年)": round(g["金額"].sum() / len(YEARS) / 1e8, 2),
                # 順位に直してからピアソン相関をとる（= Spearman）。scipy を足さずに済む
                "順位相関": round(g["数量"].rank().corr(g["単価"].rank()), 2),
            }
        )
    return (
        pd.DataFrame(rows)
        .sort_values("金額(億円/年)", ascending=False)
        .reset_index(drop=True)
    )


def main() -> None:
    path = (
        Path(sys.argv[1])
        if len(sys.argv) > 1
        else max(RAW_DIR.glob("*.xlsx"), key=lambda p: p.stat().st_mtime)
    )
    long = load(path)
    long = long[long["年"].isin(YEARS)]
    print(f"{path.name}: {min(YEARS)}〜{max(YEARS)} 年\n")

    print("■ 全体の月別（単価 = 4 年分の金額合計 ÷ 数量合計）")
    print(monthly_overall(long).to_string(), "\n")

    for month in (3, 12):
        print(f"■ {month} 月の数量の上位 5 魚種")
        print(month_mix(long, month).to_string(), "\n")

    ws = within_species(long)
    weight = ws["金額(億円/年)"]
    neg, pos = ws["順位相関"] < -0.2, ws["順位相関"] > 0.2
    print(
        f"■ 魚種ごとの数量と単価の順位相関（年平均 {MIN_TONS_PER_YEAR}t 以上、{MIN_MONTHS} か月以上水揚げ: {len(ws)} 種）"
    )
    print(
        f"  負（-0.2 未満、量が多い月ほど安い）: {neg.sum()} 種、金額の {weight[neg].sum() / weight.sum():.0%}"
    )
    print(
        f"  正（0.2 超、量が多い月ほど高い）　: {pos.sum()} 種、金額の {weight[pos].sum() / weight.sum():.0%}"
    )
    print(f"  中央値: {ws['順位相関'].median():.2f}\n")
    print(ws.to_string())


if __name__ == "__main__":
    main()
