// 出品の写真（#47）。ブラウザで縮めて JPEG にしてから Storage に送る（ADR 0004）。
// 再エンコードするので、元の写真の EXIF（位置情報を含む）は残らない。向きは見た目に焼き込まれる。

export const PHOTO_BUCKET = "lot-photos"; // 0008_lot_photo.sql のバケット名と同じ
export const PHOTO_MAX_EDGE = 1280; // 長辺の上限（px）
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024; // バケットの file_size_limit と同じ
// 品質を下げる順。最初で 2 MB に収まるのが普通で、収まらないときだけ次へ進む
const QUALITIES = [0.85, 0.7, 0.5] as const;

export type Size = { width: number; height: number };

// 長辺が max に収まるよう、縦横比を保って縮める。小さい画像は拡大しない。寸法が不正なら null
export function fitWithin(width: number, height: number, max: number): Size | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width <= 0 || height <= 0) return null;
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

// Storage に置くときの名前。元のファイル名は使わない（個人情報・衝突を避ける）
export function photoPath(id: string): string {
  return `${id}.jpg`;
}

const UUID_JPG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

// 自分の Supabase の公開バケットに置いた uuid.jpg の URL だけ true。
// 外部の URL・http・クエリ・パスの工夫を通さない（DB の lots_photo_url_shape と同じ形）
export function isPhotoUrl(
  url: string | null | undefined,
  supabaseUrl: string | null | undefined,
): boolean {
  if (!url || !supabaseUrl) return false;
  let origin: string;
  try {
    const u = new URL(supabaseUrl);
    if (u.protocol !== "https:") return false;
    origin = u.origin;
  } catch {
    return false;
  }
  const prefix = `${origin}/storage/v1/object/public/${PHOTO_BUCKET}/`;
  return url.startsWith(prefix) && UUID_JPG.test(url.slice(prefix.length));
}

// ── 縮める処理 ──────────────────────────────────────────────

export type Decoded = {
  width: number;
  height: number;
  source: unknown; // encode に渡す描画元（ブラウザでは ImageBitmap）
  close?: () => void;
};

// ブラウザの画像処理を差し替えられる形にしておく（jsdom には canvas が無いため）。
// このファイルは DOM に触れない（Vercel Functions も lots.ts 経由で読むため）。実体は photoBrowser.ts
export type PhotoDeps = {
  decode: (file: Blob) => Promise<Decoded>;
  // source を width × height に描いて JPEG にする。作れなければ null
  encode: (
    source: unknown,
    width: number,
    height: number,
    quality: number,
  ) => Promise<Blob | null>;
};

export type ResizeResult = { blob: Blob } | { error: string };

const MSG_NOT_IMAGE = "画像ファイルを選んでください";
const MSG_UNREADABLE =
  "この写真は読み込めませんでした。別の写真で試してください";
const MSG_TOO_BIG = "写真が大きすぎます。別の写真で試してください";

// 長辺 PHOTO_MAX_EDGE 以内の JPEG にする。2 MB を超えるときは品質を下げる。失敗は error（例外にしない）
export async function resizeToJpeg(
  file: Blob,
  deps: PhotoDeps, // ブラウザでは photoBrowser.ts の browserDeps
): Promise<ResizeResult> {
  if (!file.type.startsWith("image/")) return { error: MSG_NOT_IMAGE };

  let decoded: Decoded;
  try {
    decoded = await deps.decode(file);
  } catch (e) {
    console.error("写真の読み込みに失敗", e);
    return { error: MSG_UNREADABLE };
  }

  try {
    const size = fitWithin(decoded.width, decoded.height, PHOTO_MAX_EDGE);
    if (!size) return { error: MSG_UNREADABLE };
    let tooBig = false;
    for (const quality of QUALITIES) {
      const blob = await deps.encode(
        decoded.source,
        size.width,
        size.height,
        quality,
      );
      if (!blob || blob.type !== "image/jpeg") return { error: MSG_UNREADABLE };
      if (blob.size <= PHOTO_MAX_BYTES) return { blob };
      tooBig = true;
    }
    return { error: tooBig ? MSG_TOO_BIG : MSG_UNREADABLE };
  } catch (e) {
    console.error("写真の変換に失敗", e);
    return { error: MSG_UNREADABLE };
  } finally {
    decoded.close?.();
  }
}
