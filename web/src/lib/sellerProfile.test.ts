import { expect, test } from "vitest";
import { hasSellerProfile, sellerAvatar, sellerTexts } from "./sellerProfile";

const SUPABASE = "https://abcdefgh.supabase.co";
const FACE = `${SUPABASE}/storage/v1/object/public/lot-photos/44444444-4444-4444-8444-444444444444.jpg`;

const none = {
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  seller_face_url: null,
  seller_icon: null,
};

test("sellerAvatar：自分の接続先の顔写真ならそれ、無ければアイコン、どちらも無ければ null", () => {
  expect(sellerAvatar({ ...none, seller_face_url: FACE }, SUPABASE)).toEqual({
    kind: "photo",
    url: FACE,
  });
  expect(sellerAvatar({ ...none, seller_icon: "boat" }, SUPABASE)).toEqual({
    kind: "icon",
    key: "boat",
    emoji: "⛵",
    label: "船",
  });
  expect(sellerAvatar(none, SUPABASE)).toBeNull();
});

test("sellerAvatar：別のプロジェクトや外部の顔写真は出さない（アイコンがあればそちら）", () => {
  const evil = "https://evil.example/a.jpg";
  expect(sellerAvatar({ ...none, seller_face_url: evil }, SUPABASE)).toBeNull();
  expect(
    sellerAvatar({ ...none, seller_face_url: FACE }, "https://other.supabase.co"),
  ).toBeNull();
  expect(
    sellerAvatar({ ...none, seller_face_url: evil, seller_icon: "fish" }, SUPABASE),
  ).toMatchObject({ kind: "icon", key: "fish" });
});

test("sellerAvatar：決まったキー以外のアイコンは出さない", () => {
  expect(sellerAvatar({ ...none, seller_icon: "ship" }, SUPABASE)).toBeNull();
});

test("sellerTexts：前後の空白を除き、空・空白だけは null", () => {
  expect(
    sellerTexts({ seller_boat: " 海幸丸 ", seller_method: "  ", seller_note: "" }),
  ).toEqual({ boat: "海幸丸", method: null, note: null });
  expect(sellerTexts({})).toEqual({ boat: null, method: null, note: null });
});

test("hasSellerProfile：何か 1 つでもあれば true、全部空なら false", () => {
  expect(hasSellerProfile(none, SUPABASE)).toBe(false);
  expect(hasSellerProfile({ ...none, seller_boat: "  " }, SUPABASE)).toBe(false);
  expect(hasSellerProfile({ ...none, seller_note: "どうぞ" }, SUPABASE)).toBe(true);
  expect(hasSellerProfile({ ...none, seller_icon: "wave" }, SUPABASE)).toBe(true);
  expect(hasSellerProfile({ ...none, seller_face_url: FACE }, SUPABASE)).toBe(true);
  // 読めない顔写真だけのときは、枠を出さない
  expect(
    hasSellerProfile({ ...none, seller_face_url: "https://evil.example/a.jpg" }, SUPABASE),
  ).toBe(false);
});
