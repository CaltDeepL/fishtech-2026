#!/usr/bin/env bash
# DB の policy を、使い捨ての Postgres（Docker）で確かめる（#49）。
# 素の Postgres に Supabase の最小の代用（supabase/tests/00_bootstrap.sql）を作り、
# supabase/migrations/*.sql を番号順に流してから、supabase/tests/[1-9]*.sql を流す。
# migration は 3 回流して、何度流しても同じ結果になること（冪等）も確かめる。
# 1 回目と 2 回目のあいだに、0015 より前の形の行（supabase/tests/legacy_seed.sql）を入れる。
# 2 回目の 0015 がそれを小分けの行へ移し、3 回目（移行済みのデータへの流し直し）で変わらないことを、15_lot_portions.sql が確かめる。
# 使い方：scripts/test_db.sh（Docker が動いていること。イメージは PG_IMAGE で変えられる）
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE="${PG_IMAGE:-postgres:16-alpine}"
NAME="fishtech-dbtest-$$"

docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=test "$IMAGE" >/dev/null
trap 'docker stop "$NAME" >/dev/null 2>&1 || true' EXIT

psql_run() { docker exec -i "$NAME" psql -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -q "$@"; }

# 初期化のあとの再起動が終わり、TCP で受けるようになるまで待つ（最大 60 秒）
for _ in $(seq 1 60); do
  if docker exec "$NAME" psql -U postgres -h 127.0.0.1 -c 'select 1' >/dev/null 2>&1; then break; fi
  sleep 1
done

echo "== bootstrap"
psql_run <supabase/tests/00_bootstrap.sql

for pass in 1 2 3; do
  echo "== migrations（${pass} 回目）"
  for f in supabase/migrations/*.sql; do
    echo "   $f"
    psql_run <"$f" >/dev/null
  done
  if [ "$pass" = 1 ]; then
    echo "   supabase/tests/legacy_seed.sql（0015 より前の形の行）"
    psql_run <supabase/tests/legacy_seed.sql >/dev/null
  fi
done

for f in supabase/tests/[1-9]*.sql; do
  echo "== $f"
  out="$(psql_run -t -A <"$f" 2>&1)" || { echo "$out"; exit 1; }  # 失敗したら出力を見せて止まる
  echo "$out" | grep -v '^[[:space:]]*$' || true  # 結果の空行は捨てる
done
echo "== すべて通りました"
