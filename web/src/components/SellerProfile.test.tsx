import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SellerBadge } from "./SellerBadge";
import { SellerProfile } from "./SellerProfile";

const BASE = "https://abcdefgh.supabase.co";
const FACE = `${BASE}/storage/v1/object/public/lot-photos/44444444-4444-4444-8444-444444444444.jpg`;

beforeEach(() => vi.stubEnv("VITE_SUPABASE_URL", BASE));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const none = {
  seller_boat: null,
  seller_method: null,
  seller_note: null,
  seller_face_url: null,
  seller_icon: null,
};

test("SellerProfile：顔写真・船名・漁法のこだわり・ひとことを出す", () => {
  render(
    <SellerProfile
      seller="山田水産"
      profile={{
        seller_boat: "第三海幸丸",
        seller_method: "一本釣りで、釣ってすぐ神経締め",
        seller_note: "今朝の海はおだやかでした",
        seller_face_url: FACE,
        seller_icon: null,
      }}
    />,
  );
  expect(screen.getByRole("region", { name: "出品者のプロフィール" })).toBeTruthy();
  expect(screen.getByText("山田水産")).toBeTruthy();
  expect(screen.getByText("船：第三海幸丸")).toBeTruthy();
  expect(screen.getByText("一本釣りで、釣ってすぐ神経締め")).toBeTruthy();
  expect(screen.getByText("今朝の海はおだやかでした")).toBeTruthy();
  expect(
    screen.getByRole("img", { name: "山田水産の顔写真" }).getAttribute("src"),
  ).toBe(FACE);
});

test("SellerProfile：アイコンだけでも枠を出す。無い項目の見出しは出さない", () => {
  render(
    <SellerProfile seller="山田水産" profile={{ ...none, seller_icon: "boat" }} />,
  );
  expect(screen.getByRole("img", { name: "アイコン：船" }).textContent).toBe("⛵");
  expect(screen.queryByText("漁法のこだわり")).toBeNull();
  expect(screen.queryByText("ひとこと")).toBeNull();
  expect(screen.queryByText(/^船：/)).toBeNull();
});

test("SellerProfile：何も入っていなければ、枠ごと出さない", () => {
  const { container } = render(<SellerProfile seller="山田水産" profile={none} />);
  expect(container.firstChild).toBeNull();
});

test("SellerProfile：空白だけの文字は無いものとして扱い、読めない顔写真は出さない", () => {
  const { container } = render(
    <SellerProfile
      seller="山田水産"
      profile={{
        ...none,
        seller_boat: "  ",
        seller_note: " ",
        seller_face_url: "https://evil.example/a.jpg",
      }}
    />,
  );
  expect(container.firstChild).toBeNull();
});

test("SellerBadge：顔写真（またはアイコン）と、屋号（船名）を 1 行で出す", () => {
  render(
    <SellerBadge
      seller="山田水産"
      profile={{ ...none, seller_boat: "第三海幸丸", seller_icon: "fish" }}
    />,
  );
  expect(screen.getByTestId("seller-badge").textContent).toContain(
    "山田水産（第三海幸丸）",
  );
  expect(screen.getByRole("img", { name: "アイコン：魚" })).toBeTruthy();
});

test("SellerBadge：船名だけでも出し、屋号だけを足す。ひとことと漁法は一覧に出さない", () => {
  render(
    <SellerBadge
      seller="山田水産"
      profile={{ ...none, seller_boat: "海幸丸", seller_note: "ひとこと", seller_method: "漁法" }}
    />,
  );
  const text = screen.getByTestId("seller-badge").textContent;
  expect(text).toContain("山田水産（海幸丸）");
  expect(text).not.toContain("ひとこと");
  expect(text).not.toContain("漁法");
});

test("SellerBadge：顔写真・アイコン・船名のどれも無ければ、何も出さない（一覧は今までどおり）", () => {
  const { container } = render(
    <SellerBadge
      seller="山田水産"
      profile={{ ...none, seller_note: "ひとことだけ" }}
    />,
  );
  expect(container.firstChild).toBeNull();
});
