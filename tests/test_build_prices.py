import pandas as pd

from build_prices import OUT_PATH, OUT_PATHS, WEB_COPY_PATH, build_prices


def make(rows):
    return pd.DataFrame(rows, columns=["年", "月", "銘柄名", "数量", "金額"])


def test_単価は数量で重みを付けた平均になる():
    # 年ごとの単価は 100 円と 400 円。単純平均なら 250、数量加重なら 140,000 ÷ 1,100 ≒ 127
    long = make(
        [
            (2022, 3, "マダイ", 1000, 100_000),  # 100 円/kg
            (2023, 3, "マダイ", 100, 40_000),  # 400 円/kg
        ]
    )
    p = build_prices(long, years=[2022, 2023], min_total_kg=0, min_years=1)
    assert p["マダイ"]["3"]["yen_per_kg"] == round(140_000 / 1100)  # 127
    assert p["マダイ"]["3"]["total_kg"] == 1100
    assert p["マダイ"]["3"]["years"] == 2


def test_数量か金額が0以下の行は使わない():
    long = make(
        [
            (2022, 3, "マダイ", 1000, 100_000),
            (2023, 3, "マダイ", 0, 50_000),
            (2024, 3, "マダイ", -5, 1_000),
            (2025, 3, "マダイ", 100, 0),
        ]
    )
    p = build_prices(long, years=range(2022, 2026), min_total_kg=0, min_years=1)
    assert p["マダイ"]["3"] == {"yen_per_kg": 100, "total_kg": 1000, "years": 1}


def test_合計数量がしきい値未満の組は出ない():
    long = make([(2022, 3, "マダイ", 99, 9_900), (2023, 3, "マダイ", 0.5, 50)])
    assert build_prices(long, years=[2022, 2023], min_total_kg=100, min_years=1) == {}


def test_水揚げ年数がしきい値未満の組は出ない():
    long = make([(2022, 3, "マダイ", 500, 50_000)])
    assert build_prices(long, years=[2022], min_total_kg=100, min_years=2) == {}


def test_期間外の年は入らない():
    long = make([(2022, 3, "マダイ", 500, 50_000), (2026, 3, "マダイ", 500, 500_000)])
    p = build_prices(long, years=[2022], min_total_kg=100, min_years=1)
    assert p["マダイ"]["3"]["yen_per_kg"] == 100


def test_魚種と月の順に並ぶ():
    long = make(
        [
            (2022, 12, "ブリ", 500, 50_000),
            (2022, 3, "ブリ", 500, 50_000),
            (2022, 1, "アジ", 500, 50_000),
        ]
    )
    p = build_prices(long, years=[2022], min_total_kg=100, min_years=1)
    assert list(p) == sorted(p)
    assert list(p["ブリ"]) == ["3", "12"]


def test_しきい値ちょうどの組は残る():
    long = make([(2022, 3, "マダイ", 60, 6_000), (2023, 3, "マダイ", 40, 4_000)])
    p = build_prices(long, years=[2022, 2023], min_total_kg=100, min_years=2)
    assert p["マダイ"]["3"]["total_kg"] == 100


def test_同じ年の複数行は水揚げ年数を1と数える():
    long = make([(2022, 3, "マダイ", 60, 6_000), (2022, 3, "マダイ", 40, 4_000)])
    p = build_prices(long, years=[2022], min_total_kg=0, min_years=1)
    assert p["マダイ"]["3"]["years"] == 1


def test_画面用のコピーは元の_prices_json_と一致する():
    # web/src/data/prices.json は画面（Vercel の Root Directory = web）が読むコピー。
    # 食い違ったら、uv run python scripts/build_prices.py で作り直す
    assert WEB_COPY_PATH.exists()
    assert WEB_COPY_PATH.read_bytes() == OUT_PATH.read_bytes()


def test_書き出し先は元とコピーの2か所():
    assert OUT_PATHS == [OUT_PATH, WEB_COPY_PATH]
