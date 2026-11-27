const STORAGE_KEY = "fishtech:seller";

// 出品のたびに屋号を打ち直さなくて済むよう、前回の値を覚える（buyer.ts と同じ作り）
export function loadSeller(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveSeller(seller: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, seller);
  } catch {
    // 覚えられないだけなので無視する
  }
}

// ── 出品者のプロフィール（#51） ──────────────────────────────
// 船名・漁法のこだわり・ひとこと・顔写真の URL も、屋号と同じく前回の値を覚える。
// 顔写真は blob ではなく、Storage に置いた公開 URL だけを覚える（次の出品で置き直さない）
import { EMPTY_PROFILE, type SellerProfile } from "./lot.ts";
import { isPhotoUrl } from "./photo.ts";

const PROFILE_KEY = "fishtech:seller-profile";

const str = (v: unknown) => (typeof v === "string" ? v : "");

// 読めないもの・壊れた値は空にする。顔写真の URL は、自分の接続先の形でなければ捨てる。
export function loadSellerProfile(
  supabaseUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL,
): SellerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return EMPTY_PROFILE;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return EMPTY_PROFILE;
    const o = data as Record<string, unknown>;
    const face = str(o.sellerFaceUrl);
    const faceOk = isPhotoUrl(face, supabaseUrl);
    return {
      sellerBoat: str(o.sellerBoat),
      sellerMethod: str(o.sellerMethod),
      sellerNote: str(o.sellerNote),
      sellerFaceUrl: faceOk ? face : "",
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

// 書けたら true。出品フォームは覚えられなくても困らないので無視できるが、設定画面（#70）は「保存できませんでした」を出すために使う
export function saveSellerProfile(profile: SellerProfile): boolean {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}
