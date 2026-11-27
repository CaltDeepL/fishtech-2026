import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi, type Mock } from "vitest";
import { SellerProfileForm } from "./SellerProfileForm";

// 出品者のプロフィール（#51）を、設定画面で入力・保存する（#70）

const BASE = "https://abcdefgh.supabase.co";
const FACE_URL = `${BASE}/storage/v1/object/public/lot-photos/33333333-3333-4333-8333-333333333333.jpg`;
const KEY = "fishtech:seller-profile";
const resized = new Blob([new Uint8Array(10)], { type: "image/jpeg" });

beforeEach(() => {
  vi.stubEnv("VITE_SUPABASE_URL", BASE);
  localStorage.clear();
  // jsdom には無い
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllEnvs();
});

type Props = ComponentProps<typeof SellerProfileForm>;
type Upload = NonNullable<Props["onUploadPhoto"]>;
type Resize = NonNullable<Props["resizePhoto"]>;

function setup(over: { onUploadPhoto?: Mock<Upload> | null } = {}) {
  const onUploadPhoto: Mock<Upload> | undefined =
    over.onUploadPhoto === null
      ? undefined
      : (over.onUploadPhoto ??
        vi.fn<Upload>().mockResolvedValue({ url: FACE_URL }));
  const resizePhoto = vi.fn<Resize>().mockResolvedValue({ blob: resized });
  render(
    <SellerProfileForm
      onUploadPhoto={onUploadPhoto}
      resizePhoto={resizePhoto}
    />,
  );
  return { onUploadPhoto };
}

const BOAT = "船名（30 文字まで）";
const METHOD = "漁法のこだわり（100 文字まで）";
const NOTE = "ひとこと（100 文字まで）";
const FACE_LABEL = "顔写真（任意）";

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "プロフィールを保存" }));
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");
const file = () =>
  new File([new Uint8Array(10)], "face.jpg", { type: "image/jpeg" });

async function pickFace() {
  fireEvent.change(screen.getByLabelText(FACE_LABEL), {
    target: { files: [file()] },
  });
  await screen.findByRole("img", { name: "選んだ顔写真" });
}

test("入力して保存すると、前後の空白を除いた値が端末に残る", async () => {
  setup();
  type(BOAT, " 第三海幸丸 ");
  type(METHOD, "一本釣り");
  type(NOTE, "今朝の海はおだやかでした");
  save();
  await screen.findByText("保存しました");
  expect(stored()).toEqual({
    sellerBoat: "第三海幸丸",
    sellerMethod: "一本釣り",
    sellerNote: "今朝の海はおだやかでした",
    sellerFaceUrl: "",
  });
});

test("保存済みの値が、開いたときに入っている（再読み込みしても残る）", () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({ sellerBoat: "第三海幸丸", sellerNote: "よろしく" }),
  );
  setup();
  expect((screen.getByLabelText(BOAT) as HTMLInputElement).value).toBe(
    "第三海幸丸",
  );
  expect((screen.getByLabelText(NOTE) as HTMLTextAreaElement).value).toBe(
    "よろしく",
  );
});

test("上限を超えたら、保存せずに欄ごとにメッセージを出す", () => {
  setup();
  type(BOAT, "あ".repeat(31));
  type(METHOD, "あ".repeat(101));
  type(NOTE, "あ".repeat(101));
  save();
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(screen.getByText("船名は 30 文字以内にしてください")).toBeTruthy();
  expect(
    screen.getByText("漁法のこだわりは 100 文字以内にしてください"),
  ).toBeTruthy();
  expect(screen.getByText("ひとことは 100 文字以内にしてください")).toBeTruthy();
  expect(screen.queryByText("保存しました")).toBeNull();
});

test("顔写真を選ぶと縮めて置き、保存すると URL が端末に残る", async () => {
  const { onUploadPhoto } = setup();
  await pickFace();
  save();
  await screen.findByText("保存しました");
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(stored()).toMatchObject({ sellerFaceUrl: FACE_URL });
});

test("選んだ顔写真は「顔写真を外す」で外せる。外したら置かず、保存にも載らない", async () => {
  const { onUploadPhoto } = setup();
  await pickFace();
  fireEvent.click(screen.getByRole("button", { name: "顔写真を外す" }));
  expect(screen.queryByRole("img", { name: "選んだ顔写真" })).toBeNull();
  save();
  await screen.findByText("保存しました");
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(stored().sellerFaceUrl).toBe("");
});

test("保存済みの顔写真が出る。外して保存すると、端末からも消える", async () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({ sellerFaceUrl: FACE_URL, sellerBoat: "第三海幸丸" }),
  );
  setup();
  expect(screen.getByRole("img", { name: "いまの顔写真" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "顔写真を外す" }));
  expect(screen.queryByRole("img", { name: "いまの顔写真" })).toBeNull();
  save();
  await screen.findByText("保存しました");
  expect(stored()).toMatchObject({ sellerFaceUrl: "", sellerBoat: "第三海幸丸" });
});

test("顔写真を置けなかったら、保存しない（入力は残す）", async () => {
  setup({
    onUploadPhoto: vi
      .fn<Upload>()
      .mockResolvedValue({ error: "写真を置けませんでした（テスト）" }),
  });
  type(BOAT, "第三海幸丸");
  await pickFace();
  save();
  await screen.findByText("写真を置けませんでした（テスト）");
  expect(localStorage.getItem(KEY)).toBeNull();
  expect((screen.getByLabelText(BOAT) as HTMLInputElement).value).toBe(
    "第三海幸丸",
  );
  expect(screen.getByRole("img", { name: "選んだ顔写真" })).toBeTruthy();
});

test("端末に書けなかったら「保存できませんでした」を出す。押し直しても顔写真は置き直さない", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new Error("quota（テスト）");
  });
  const { onUploadPhoto } = setup();
  await pickFace();
  save();
  await screen.findByText(/保存できませんでした/);
  expect(screen.queryByText("保存しました")).toBeNull();
  save();
  await screen.findByText("保存しました");
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(stored()).toMatchObject({ sellerFaceUrl: FACE_URL });
});

test("接続先と合わない保存済みの顔写真 URL は使わない", () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({ sellerFaceUrl: FACE_URL.replace("abcdefgh", "other") }),
  );
  setup();
  expect(screen.queryByRole("img", { name: "いまの顔写真" })).toBeNull();
});

test("onUploadPhoto が無いときは、顔写真の欄を出さない（文字の欄は出す）", () => {
  setup({ onUploadPhoto: null });
  expect(screen.queryByLabelText(FACE_LABEL)).toBeNull();
  expect(screen.getByLabelText(BOAT)).toBeTruthy();
});

test("入力を変えると「保存しました」は消える（保存前の内容と食い違うため）", async () => {
  setup();
  type(BOAT, "第三海幸丸");
  save();
  await screen.findByText("保存しました");
  type(BOAT, "第五海幸丸");
  expect(screen.queryByText("保存しました")).toBeNull();
});

test("保存中（顔写真を置いている間）は、入力欄を触れない。保存した内容と画面が食い違わない", async () => {
  let release: (r: { url: string }) => void = () => {};
  const onUploadPhoto = vi.fn<Upload>(
    () => new Promise((resolve) => (release = resolve)),
  );
  setup({ onUploadPhoto });
  type(BOAT, "第三海幸丸");
  await pickFace();
  save();
  // fieldset disabled は、入力欄の .disabled ではなく :disabled に現れる
  await waitFor(() =>
    expect(screen.getByLabelText(BOAT).matches(":disabled")).toBe(true),
  );
  release({ url: FACE_URL });
  await screen.findByText("保存しました");
  expect(screen.getByLabelText(BOAT).matches(":disabled")).toBe(false);
});
