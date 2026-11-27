import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi, type Mock } from "vitest";
import { LotForm } from "./LotForm";

// 出品者のプロフィール（#51）。入力と保存は設定画面（#70。SellerProfileForm.test.tsx）に移った。
// 出品フォームは、保存済みのプロフィールを読んで行に載せるだけ

const NOW = new Date(2026, 10, 15, 12, 0, 0);
const BASE = "https://abcdefgh.supabase.co";
const FACE_URL = `${BASE}/storage/v1/object/public/lot-photos/33333333-3333-4333-8333-333333333333.jpg`;
const resized = new Blob([new Uint8Array(10)], { type: "image/jpeg" });

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", BASE);
  // jsdom には無い
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllEnvs();
});

type Props = ComponentProps<typeof LotForm>;
type Upload = NonNullable<Props["onUploadPhoto"]>;
type Resize = NonNullable<Props["resizePhoto"]>;

function setup(
  over: {
    onSubmit?: Mock<Props["onSubmit"]>;
    onUploadPhoto?: Mock<Upload> | null; // null = 渡さない
  } = {},
) {
  const onSubmit =
    over.onSubmit ?? vi.fn<Props["onSubmit"]>().mockResolvedValue({});
  const onUploadPhoto: Mock<Upload> | undefined =
    over.onUploadPhoto === null
      ? undefined
      : (over.onUploadPhoto ??
        vi.fn<Upload>().mockResolvedValue({ url: FACE_URL }));
  const resizePhoto = vi.fn<Resize>().mockResolvedValue({ blob: resized });
  localStorage.setItem("fishtech:buyer", "山田水産"); // 屋号は設定画面で保存したもの（#72）
  render(
    <LotForm
      onSubmit={onSubmit}
      onUploadPhoto={onUploadPhoto}
      resizePhoto={resizePhoto}
      now={() => NOW}
    />,
  );
  return { onSubmit, onUploadPhoto };
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValid() {
  type("魚種（カタカナ）", "ノドグロ");
  type("量（kg）", "2.5");
  type("開始価格（円）", "5000");
  type("下限価格（円）", "3000");
}

const PROFILE_KEY = "fishtech:seller-profile";

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
const lastRow = (onSubmit: Mock<Props["onSubmit"]>) =>
  onSubmit.mock.calls[0][0];

function save(profile: Record<string, string>) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

test("出品フォームには、プロフィールの欄も顔写真の欄も無い（設定画面へ移した）", () => {
  setup();
  expect(screen.queryByLabelText(/船名/)).toBeNull();
  expect(screen.queryByLabelText(/漁法のこだわり/)).toBeNull();
  expect(screen.queryByLabelText(/ひとこと/)).toBeNull();
  expect(screen.queryByLabelText(/顔写真/)).toBeNull();
  expect(screen.queryByText("出品者のプロフィール（任意）")).toBeNull();
  expect(screen.getByLabelText("写真（任意）")).toBeTruthy(); // 魚の写真は残る
});

test("設定画面で保存したプロフィールが、行に載る。空は null", async () => {
  save({
    sellerBoat: "第三海幸丸",
    sellerNote: "今朝の海はおだやかでした",
    sellerFaceUrl: FACE_URL,
  });
  const { onSubmit, onUploadPhoto } = setup();
  fillValid();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit)).toMatchObject({
    seller_boat: "第三海幸丸",
    seller_method: null,
    seller_note: "今朝の海はおだやかでした",
    seller_face_url: FACE_URL,
  });
  expect(onUploadPhoto).not.toHaveBeenCalled(); // 顔写真は置き直さない
});

test("プロフィールが無ければ、すべて null で出品できる", async () => {
  const { onSubmit } = setup();
  fillValid();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit)).toMatchObject({
    seller_boat: null,
    seller_method: null,
    seller_note: null,
    seller_face_url: null,
  });
});

test("接続先と合わない顔写真の URL は、行に載せない", async () => {
  save({ sellerFaceUrl: FACE_URL.replace("abcdefgh", "other") });
  const { onSubmit } = setup();
  fillValid();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit).seller_face_url).toBeNull();
});

test("出品しても、保存済みのプロフィールを書き換えない。「続けて出品」でも同じ値が入る", async () => {
  const profile = { sellerBoat: "第三海幸丸", sellerFaceUrl: FACE_URL };
  save(profile);
  const { onSubmit } = setup();
  fillValid();
  submit();
  fireEvent.click(await screen.findByRole("button", { name: "続けて出品" }));
  expect(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null")).toEqual(
    profile,
  );
  fillValid();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
  expect(onSubmit.mock.calls[1][0]).toMatchObject({
    seller_boat: "第三海幸丸",
    seller_face_url: FACE_URL,
  });
});

test("保存済みのプロフィールが長すぎるときは、出品せず、設定画面で直すよう伝える", async () => {
  save({ sellerBoat: "あ".repeat(31) });
  const { onSubmit } = setup();
  fillValid();
  submit();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(
    await screen.findByText(/設定画面の出品者のプロフィールが長すぎます/),
  ).toBeTruthy();
});
