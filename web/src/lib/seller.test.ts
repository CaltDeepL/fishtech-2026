import { beforeEach, expect, test, vi } from "vitest";
import { EMPTY_PROFILE } from "./lot";
import {
  loadSeller,
  loadSellerProfile,
  saveSeller,
  saveSellerProfile,
} from "./seller";

const SUPABASE = "https://abcdefgh.supabase.co";
const FACE = `${SUPABASE}/storage/v1/object/public/lot-photos/55555555-5555-4555-8555-555555555555.jpg`;

beforeEach(() => localStorage.clear());

test("屋号：保存した値を読める。何も無ければ空", () => {
  expect(loadSeller()).toBe("");
  saveSeller("山田水産");
  expect(loadSeller()).toBe("山田水産");
});

test("プロフィール：何も無ければ空", () => {
  expect(loadSellerProfile(SUPABASE)).toEqual(EMPTY_PROFILE);
});

test("プロフィール：保存した 5 項目（顔写真の URL を含む）を読める", () => {
  const p = {
    sellerBoat: "第三海幸丸",
    sellerMethod: "一本釣り",
    sellerNote: "よろしく",
    sellerIcon: "",
    sellerFaceUrl: FACE,
  };
  saveSellerProfile(p);
  expect(loadSellerProfile(SUPABASE)).toEqual(p);
});

test("プロフィール：アイコンも覚える", () => {
  saveSellerProfile({ ...EMPTY_PROFILE, sellerIcon: "rod" });
  expect(loadSellerProfile(SUPABASE).sellerIcon).toBe("rod");
});

test("プロフィール：自分の接続先でない顔写真の URL は捨てる", () => {
  saveSellerProfile({ ...EMPTY_PROFILE, sellerFaceUrl: "https://evil.example/a.jpg" });
  expect(loadSellerProfile(SUPABASE).sellerFaceUrl).toBe("");
  saveSellerProfile({ ...EMPTY_PROFILE, sellerFaceUrl: FACE });
  expect(loadSellerProfile("https://other.supabase.co").sellerFaceUrl).toBe("");
});

test("プロフィール：決まったキー以外のアイコンは捨てる", () => {
  saveSellerProfile({ ...EMPTY_PROFILE, sellerIcon: "ship" });
  expect(loadSellerProfile(SUPABASE).sellerIcon).toBe("");
});

test("プロフィール：顔写真とアイコンが両方あれば、顔写真だけ残す", () => {
  saveSellerProfile({ ...EMPTY_PROFILE, sellerFaceUrl: FACE, sellerIcon: "boat" });
  expect(loadSellerProfile(SUPABASE)).toMatchObject({
    sellerFaceUrl: FACE,
    sellerIcon: "",
  });
});

test("プロフィール：壊れた値・文字列でない値は空にする", () => {
  localStorage.setItem("fishtech:seller-profile", "{broken");
  expect(loadSellerProfile(SUPABASE)).toEqual(EMPTY_PROFILE);
  localStorage.setItem("fishtech:seller-profile", "123");
  expect(loadSellerProfile(SUPABASE)).toEqual(EMPTY_PROFILE);
  localStorage.setItem("fishtech:seller-profile", '{"sellerBoat": 5, "sellerNote": null}');
  expect(loadSellerProfile(SUPABASE)).toEqual(EMPTY_PROFILE);
});

test("プロフィール：localStorage が使えなくても例外にしない", () => {
  const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(loadSellerProfile(SUPABASE)).toEqual(EMPTY_PROFILE);
  expect(() => saveSellerProfile(EMPTY_PROFILE)).not.toThrow();
  get.mockRestore();
  set.mockRestore();
});
