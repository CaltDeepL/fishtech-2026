import { expect, test } from "vitest";
import { hasSellerProfile, sellerFace, sellerTexts } from "./sellerProfile";

const SUPABASE = "https://abcdefgh.supabase.co";
const FACE = `${SUPABASE}/storage/v1/object/public/lot-photos/44444444-4444-4444-8444-444444444444.jpg`;

const none = {
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  seller_face_url: null,
};

test("sellerFace：自分の接続先の顔写真ならその URL、無ければ null", () => {
  expect(sellerFace({ ...none, seller_face_url: FACE }, SUPABASE)).toBe(FACE);
  expect(sellerFace(none, SUPABASE)).toBeNull();
});

test("sellerFace：別のプロジェクトや外部の顔写真は出さない", () => {
  expect(
    sellerFace({ ...none, seller_face_url: "https://evil.example/a.jpg" }, SUPABASE),
  ).toBeNull();
  expect(
    sellerFace({ ...none, seller_face_url: FACE }, "https://other.supabase.co"),
  ).toBeNull();
  expect(sellerFace({ ...none, seller_face_url: FACE }, undefined)).toBeNull();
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
  expect(hasSellerProfile({ ...none, seller_face_url: FACE }, SUPABASE)).toBe(true);
  // 読めない顔写真だけのときは、枠を出さない
  expect(
    hasSellerProfile({ ...none, seller_face_url: "https://evil.example/a.jpg" }, SUPABASE),
  ).toBe(false);
});
