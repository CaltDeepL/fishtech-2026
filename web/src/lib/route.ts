// 消費者版の魚のページの URL は /?lot=<lots.id>（QR にはこの URL を入れる）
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

// 画面の振り分け。?lot= があれば魚のページ（QR）。無ければ ?view= で業者版・消費者版の一覧、どちらも無ければ入口
export type Screen =
  | { kind: "home" }
  | { kind: "business" }
  | { kind: "consumer" }
  | { kind: "business-settings" } // 設定画面（見た目だけ。#64）
  | { kind: "consumer-settings" }
  | { kind: "lot"; id: string }
  | { kind: "invalid" };

export const HOME_PATH = "/";
export const BUSINESS_PATH = "/?view=business";
export const CONSUMER_PATH = "/?view=consumer";
export const BUSINESS_SETTINGS_PATH = "/?view=business-settings";
export const CONSUMER_SETTINGS_PATH = "/?view=consumer-settings";

export function parseScreen(search: string): Screen {
  const lot = parseLotId(search);
  if (lot.kind !== "none") return lot;
  const view = new URLSearchParams(search).get("view");
  if (view === "business") return { kind: "business" };
  if (view === "consumer") return { kind: "consumer" };
  if (view === "business-settings") return { kind: "business-settings" };
  if (view === "consumer-settings") return { kind: "consumer-settings" };
  return { kind: "home" };
}
