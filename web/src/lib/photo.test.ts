import { expect, test, vi } from "vitest";
import {
  PHOTO_BUCKET,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_EDGE,
  fitWithin,
  isPhotoUrl,
  photoPath,
  resizeToJpeg,
  type PhotoDeps,
} from "./photo";

const ID = "11111111-1111-4111-8111-111111111111";
const BASE = "https://abcdefgh.supabase.co";
const PREFIX = `${BASE}/storage/v1/object/public/${PHOTO_BUCKET}`;

test("定数は DB・バケットの設定と同じ値（長辺 1280px・2 MB）", () => {
  expect(PHOTO_MAX_EDGE).toBe(1280);
  expect(PHOTO_MAX_BYTES).toBe(2 * 1024 * 1024);
  expect(PHOTO_BUCKET).toBe("lot-photos");
});

// ── fitWithin ──────────────────────────────────────────────

test("fitWithin：長辺が上限を超える横長は、長辺を上限にして縦横比を保つ", () => {
  expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
});

test("fitWithin：縦長は、縦を上限にする", () => {
  expect(fitWithin(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 });
});

test("fitWithin：長辺がちょうど上限なら、そのまま", () => {
  expect(fitWithin(1280, 720, 1280)).toEqual({ width: 1280, height: 720 });
});

test("fitWithin：上限より小さい画像は拡大しない", () => {
  expect(fitWithin(800, 600, 1280)).toEqual({ width: 800, height: 600 });
});

test("fitWithin：丸めても短辺が 0 にならない", () => {
  expect(fitWithin(10000, 1, 1280)).toEqual({ width: 1280, height: 1 });
});

test("fitWithin：幅か高さが 0 以下・非有限なら null", () => {
  expect(fitWithin(0, 100, 1280)).toBeNull();
  expect(fitWithin(100, -1, 1280)).toBeNull();
  expect(fitWithin(Number.NaN, 100, 1280)).toBeNull();
  expect(fitWithin(Number.POSITIVE_INFINITY, 100, 1280)).toBeNull();
});

// ── photoPath ──────────────────────────────────────────────

test("photoPath：uuid に .jpg を付ける（元のファイル名は使わない）", () => {
  expect(photoPath(ID)).toBe(`${ID}.jpg`);
});

// ── isPhotoUrl ─────────────────────────────────────────────

test("isPhotoUrl：自分の Supabase の公開バケットの uuid.jpg だけ通す", () => {
  expect(isPhotoUrl(`${PREFIX}/${ID}.jpg`, BASE)).toBe(true);
  // 末尾のスラッシュ付きの接続先でも同じ
  expect(isPhotoUrl(`${PREFIX}/${ID}.jpg`, `${BASE}/`)).toBe(true);
});

test.each([
  ["外部ドメイン", `https://evil.example/storage/v1/object/public/${PHOTO_BUCKET}/${ID}.jpg`],
  ["似たドメイン", `https://abcdefgh.supabase.co.evil.example/storage/v1/object/public/${PHOTO_BUCKET}/${ID}.jpg`],
  ["http", `http://abcdefgh.supabase.co/storage/v1/object/public/${PHOTO_BUCKET}/${ID}.jpg`],
  ["javascript:", "javascript:alert(1)"],
  ["data:", "data:image/jpeg;base64,AAAA"],
  ["別のバケット", `${BASE}/storage/v1/object/public/other/${ID}.jpg`],
  ["公開でないパス", `${BASE}/storage/v1/object/sign/${PHOTO_BUCKET}/${ID}.jpg`],
  ["拡張子が違う", `${PREFIX}/${ID}.png`],
  ["拡張子が無い", `${PREFIX}/${ID}`],
  ["uuid でない名前", `${PREFIX}/photo.jpg`],
  ["パスをたどる", `${PREFIX}/../x/${ID}.jpg`],
  ["サブフォルダ", `${PREFIX}/a/${ID}.jpg`],
  ["クエリ付き", `${PREFIX}/${ID}.jpg?x=1`],
  ["フラグメント付き", `${PREFIX}/${ID}.jpg#x`],
  ["前後に空白", ` ${PREFIX}/${ID}.jpg`],
  ["空文字", ""],
])("isPhotoUrl：%s は拒否する", (_name, url) => {
  expect(isPhotoUrl(url, BASE)).toBe(false);
});

test("isPhotoUrl：null・undefined・接続先が空なら拒否する", () => {
  expect(isPhotoUrl(null, BASE)).toBe(false);
  expect(isPhotoUrl(undefined, BASE)).toBe(false);
  expect(isPhotoUrl(`${PREFIX}/${ID}.jpg`, "")).toBe(false);
  expect(isPhotoUrl(`${PREFIX}/${ID}.jpg`, "not a url")).toBe(false);
});

// ── resizeToJpeg ───────────────────────────────────────────

const jpegBlob = (bytes: number) =>
  new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });

function fakeDeps(over: Partial<PhotoDeps> = {}) {
  const close = vi.fn();
  const decode = vi
    .fn()
    .mockResolvedValue({ width: 4000, height: 3000, source: {}, close });
  const encode = vi.fn().mockResolvedValue(jpegBlob(1000));
  const deps: PhotoDeps = { decode, encode, ...over };
  return { deps, decode, encode, close };
}

const file = (type = "image/png") =>
  new File([new Uint8Array(10)], "IMG_0001.HEIC", { type });

test("resizeToJpeg：長辺 1280px に収めて JPEG にし、元の画像は閉じる", async () => {
  const { deps, decode, encode, close } = fakeDeps();
  const f = file();
  const result = await resizeToJpeg(f, deps);
  expect(result).toEqual({ blob: expect.any(Blob) });
  if ("error" in result) throw new Error("unreachable");
  expect(result.blob.type).toBe("image/jpeg");
  expect(decode).toHaveBeenCalledWith(f);
  // 第 2・3 引数が縮めた寸法、第 4 引数が JPEG の品質
  expect(encode).toHaveBeenCalledWith(
    expect.anything(),
    1280,
    960,
    expect.any(Number),
  );
  expect(close).toHaveBeenCalledTimes(1);
});

test("resizeToJpeg：2 MB を超えたら品質を下げて作り直す", async () => {
  const encode = vi
    .fn()
    .mockResolvedValueOnce(jpegBlob(PHOTO_MAX_BYTES + 1))
    .mockResolvedValueOnce(jpegBlob(PHOTO_MAX_BYTES - 1));
  const { deps } = fakeDeps({ encode });
  const result = await resizeToJpeg(file(), deps);
  expect("blob" in result).toBe(true);
  expect(encode).toHaveBeenCalledTimes(2);
  const q1 = encode.mock.calls[0][3] as number;
  const q2 = encode.mock.calls[1][3] as number;
  expect(q2).toBeLessThan(q1);
});

test("resizeToJpeg：どの品質でも 2 MB を超えるなら error", async () => {
  const encode = vi.fn().mockResolvedValue(jpegBlob(PHOTO_MAX_BYTES + 1));
  const { deps, close } = fakeDeps({ encode });
  const result = await resizeToJpeg(file(), deps);
  expect(result).toEqual({ error: expect.stringContaining("大きすぎ") });
  expect(close).toHaveBeenCalledTimes(1);
});

test("resizeToJpeg：画像でないファイルは、読み込まずに error", async () => {
  const { deps, decode } = fakeDeps();
  const result = await resizeToJpeg(file("application/pdf"), deps);
  expect(result).toEqual({ error: expect.stringContaining("画像") });
  expect(decode).not.toHaveBeenCalled();
});

test("resizeToJpeg：読み込めない画像（decode の失敗）は error", async () => {
  const decode = vi.fn().mockRejectedValue(new Error("bad image"));
  const { deps } = fakeDeps({ decode });
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const result = await resizeToJpeg(file(), deps);
  expect(result).toEqual({ error: expect.stringContaining("読み込めません") });
  spy.mockRestore();
});

test("resizeToJpeg：寸法が不正な画像（0×0）は error で、閉じる", async () => {
  const close = vi.fn();
  const decode = vi
    .fn()
    .mockResolvedValue({ width: 0, height: 0, source: {}, close });
  const { deps } = fakeDeps({ decode });
  const result = await resizeToJpeg(file(), deps);
  expect("error" in result).toBe(true);
  expect(close).toHaveBeenCalledTimes(1);
});

test("resizeToJpeg：エンコードが失敗（null や例外）しても error で、閉じる", async () => {
  const close = vi.fn();
  const decode = vi
    .fn()
    .mockResolvedValue({ width: 100, height: 100, source: {}, close });
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const encode of [
    vi.fn().mockResolvedValue(null),
    vi.fn().mockRejectedValue(new Error("canvas")),
  ]) {
    const result = await resizeToJpeg(file(), { decode, encode });
    expect("error" in result).toBe(true);
  }
  expect(close).toHaveBeenCalledTimes(2);
  spy.mockRestore();
});

test("resizeToJpeg：encode が JPEG 以外を返したら error（ブラウザが JPEG を作れない場合）", async () => {
  const encode = vi
    .fn()
    .mockResolvedValue(new Blob([new Uint8Array(10)], { type: "image/png" }));
  const { deps } = fakeDeps({ encode });
  const result = await resizeToJpeg(file(), deps);
  expect("error" in result).toBe(true);
});
