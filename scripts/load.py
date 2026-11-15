"""水揚げデータの Excel を読み、縦長の表に直して年ごとの合計を表示する。

使い方: python scripts/load.py [Excel のパス]（省略時は data/raw/ の最新の .xlsx）
"""

import sys
import unicodedata
from pathlib import Path

import pandas as pd

RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"
KEYS = ["年", "地区名", "漁名", "銘柄名"]


def load(path: Path) -> pd.DataFrame:
    """1 行 = 年・月・地区・漁法・魚種 の縦長の表を返す。数量は kg、金額は円。"""
    df = pd.read_excel(path)
    df.columns = [str(c).strip() for c in df.columns]
    df["銘柄名"] = (
        df["銘柄名"].astype(str).map(lambda s: unicodedata.normalize("NFKC", s).strip())
    )

    parts = []
    for month in range(1, 13):
        part = df[KEYS].copy()
        part["月"] = month
        part["数量"] = pd.to_numeric(df[f"数量{month:02d}月"], errors="coerce").fillna(
            0
        )
        part["金額"] = pd.to_numeric(df[f"金額{month:02d}月"], errors="coerce").fillna(
            0
        )
        parts.append(part)
    long = pd.concat(parts, ignore_index=True)
    return long[(long["数量"] != 0) | (long["金額"] != 0)]


def main() -> None:
    path = (
        Path(sys.argv[1])
        if len(sys.argv) > 1
        else max(RAW_DIR.glob("*.xlsx"), key=lambda p: p.stat().st_mtime)
    )
    long = load(path)
    last = long.loc[long["年"] == long["年"].max(), "月"].max()
    print(
        f"{path.name}: {len(long):,} 行、{long['年'].min()}年〜{long['年'].max()}年{last}月"
    )

    yearly = long.groupby("年")[["数量", "金額"]].sum()
    yearly["数量(t)"] = (yearly["数量"] / 1e3).round()
    yearly["金額(億円)"] = (yearly["金額"] / 1e8).round(1)
    print(yearly[["数量(t)", "金額(億円)"]].tail(5).to_string())


if __name__ == "__main__":
    main()
