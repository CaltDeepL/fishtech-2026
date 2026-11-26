// 消費者版の URL は /?lot=<lots.id>（QR にはこの URL を入れる）
export type Route =
  | { kind: "none" } // ?lot= が無い → 業者版
  | { kind: "lot"; id: string }
  | { kind: "invalid" }; // ?lot= はあるが uuid ではない → 「見つかりません」

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parseLotId(search: string): Route {
  const raw = new URLSearchParams(search).get("lot");
  if (raw === null) return { kind: "none" };
  const id = raw.trim().toLowerCase();
  return UUID.test(id) ? { kind: "lot", id } : { kind: "invalid" };
}

// QR に入れる消費者版の URL。parseLotId と対になる
export function lotUrl(origin: string, id: string): string {
  return `${origin.replace(/\/+$/, "")}/?lot=${encodeURIComponent(id)}`;
}
