#!/usr/bin/env bash
# Touch! の見本（supabase/seed/demo.sql）の写真を、本番の Storage（lot-photos）に上げる。
# supabase/seed/photos/*.jpg を、同じファイル名（<uuid>.jpg）で置く。何度流しても同じ結果になる（上げ済みは飛ばす）。
# 画面の出品と同じ anon キーで置く（ADR 0004：anon は lot-photos の直下に uuid.jpg を置けるだけ。上書き・削除はできない）。
# 使い方：scripts/upload_demo_photos.sh（web/.env.local に VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY があること）
# 上げたあとで、supabase/seed/demo.sql を SQL Editor で流す。
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE="web/.env.local"
[ -f "$ENV_FILE" ] || { echo "$ENV_FILE がありません（web/.env.example を写して埋める）" >&2; exit 1; }

# .env.local から 2 つの値だけを読む（ファイルを source しない）。値の前後の引用符は外す
read_env() { grep -E "^$1=" "$ENV_FILE" | tail -n 1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//'; }
URL="$(read_env VITE_SUPABASE_URL)"
KEY="$(read_env VITE_SUPABASE_ANON_KEY)"
[ -n "$URL" ] && [ -n "$KEY" ] || { echo "VITE_SUPABASE_URL か VITE_SUPABASE_ANON_KEY が空です" >&2; exit 1; }
URL="${URL%/}"

# demo.sql の photo_base と接続先がずれていると、上げても画面に出ない（isPhotoUrl が別の接続先の URL を通さない）
if ! grep -qF "'$URL/storage/v1/object/public/lot-photos/'" supabase/seed/demo.sql; then
  echo "注意：supabase/seed/demo.sql の photo_base が $URL と違います。demo.sql を直してから流してください" >&2
fi

TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
ok=0; skip=0; ng=0
for f in supabase/seed/photos/*.jpg; do
  name="$(basename "$f")"
  code="$(curl -sS -o "$TMP" -w '%{http_code}' -X POST \
    -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    -H "Content-Type: image/jpeg" -H "x-upsert: false" \
    --data-binary "@$f" "$URL/storage/v1/object/lot-photos/$name")"
  body="$(cat "$TMP" 2>/dev/null || true)"
  if [ "$code" = "200" ]; then
    echo "上げた    $name"; ok=$((ok + 1))
  elif echo "$body" | grep -qiE 'duplicate|already exists'; then
    echo "上げ済み  $name"; skip=$((skip + 1))
  else
    echo "失敗      $name（HTTP $code）$body" >&2; ng=$((ng + 1))
  fi
done
echo "== 上げた $ok 枚・上げ済み $skip 枚・失敗 $ng 枚"
[ "$ng" = 0 ]
