"""石川県オープンデータ（CKAN）から、水揚げデータの最新の Excel を data/raw/ に保存する。"""

import json
import urllib.request
from pathlib import Path

API = "https://ckan.opendata.pref.ishikawa.lg.jp/api/3/action/package_show?id=fish"
RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"


def latest_xlsx_url() -> str:
    with urllib.request.urlopen(API, timeout=30) as res:
        package = json.load(res)["result"]
    xlsx = [
        r
        for r in package["resources"]
        if r.get("format", "").lower() in ("xlsx", "excel")
    ]
    if not xlsx:
        raise SystemExit("Excel のリソースが見つからない")
    newest = max(xlsx, key=lambda r: r.get("last_modified") or r.get("created") or "")
    return newest["url"]


def main() -> None:
    url = latest_xlsx_url()
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    dest = RAW_DIR / "fish_latest.xlsx"
    print(f"取得: {url}")
    urllib.request.urlretrieve(url, dest)
    print(f"保存: {dest}（{dest.stat().st_size / 1e6:.1f} MB）")


if __name__ == "__main__":
    main()
