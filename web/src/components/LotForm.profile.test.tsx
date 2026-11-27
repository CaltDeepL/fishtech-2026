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

// 出品者のプロフィール（#51）：入力・覚える・顔写真かアイコン・外す

const NOW = new Date(2026, 10, 15, 12, 0, 0);
const BASE = "https://abcdefgh.supabase.co";
const FISH_URL = `${BASE}/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg`;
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
  type("出品者（屋号）", "山田水産");
  type("魚種（カタカナ）", "ノドグロ");
  type("量（kg）", "2.5");
  type("開始価格（円）", "5000");
  type("下限価格（円）", "3000");
}

const BOAT = "船名（30 文字まで）";
const METHOD = "漁法のこだわり（100 文字まで）";
const NOTE = "ひとこと（100 文字まで）";
const FACE_LABEL = "顔写真（任意。選ぶとアイコンは外れます）";

const file = () =>
  new File([new Uint8Array(10)], "face.jpg", { type: "image/jpeg" });

async function pickFace() {
  fireEvent.change(screen.getByLabelText(FACE_LABEL), {
    target: { files: [file()] },
  });
  await screen.findByRole("img", { name: "選んだ顔写真" });
}

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));
const icon = (name: string) => screen.getByRole("button", { name });
const lastRow = (onSubmit: Mock<Props["onSubmit"]>) =>
  onSubmit.mock.calls[0][0];

test("プロフィールを入れて出品すると、前後の空白を除いた値が行に載る。空欄は null", async () => {
  const { onSubmit } = setup();
  fillValid();
  type(BOAT, " 第三海幸丸 ");
  type(NOTE, "今朝の海はおだやかでした");
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit)).toMatchObject({
    seller_boat: "第三海幸丸",
    seller_method: null,
    seller_note: "今朝の海はおだやかでした",
    seller_face_url: null,
    seller_icon: null,
  });
});

test("上限を超えたら、出品せずに欄ごとにメッセージを出す", () => {
  const { onSubmit } = setup();
  fillValid();
  type(BOAT, "あ".repeat(31));
  type(METHOD, "あ".repeat(101));
  type(NOTE, "あ".repeat(101));
  submit();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText("船名は 30 文字以内にしてください")).toBeTruthy();
  expect(
    screen.getByText("漁法のこだわりは 100 文字以内にしてください"),
  ).toBeTruthy();
  expect(screen.getByText("ひとことは 100 文字以内にしてください")).toBeTruthy();
});

test("アイコンを選ぶと行に載る。もう一度押すと外れる", async () => {
  const { onSubmit } = setup();
  fillValid();
  fireEvent.click(icon("船"));
  expect(icon("船").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(icon("船"));
  expect(icon("船").getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(icon("魚"));
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit)).toMatchObject({
    seller_icon: "fish",
    seller_face_url: null,
  });
});

test("顔写真を選ぶと縮めて置き、その URL が行に載る。アイコンは送らない", async () => {
  const { onSubmit, onUploadPhoto } = setup();
  fillValid();
  fireEvent.click(icon("波"));
  await pickFace();
  // 顔写真を選んだら、アイコンは外れる
  expect(icon("波").getAttribute("aria-pressed")).toBe("false");
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(lastRow(onSubmit)).toMatchObject({
    seller_face_url: FACE_URL,
    seller_icon: null,
  });
});

test("顔写真のあとにアイコンを選ぶと、顔写真が外れて、置かない", async () => {
  const { onSubmit, onUploadPhoto } = setup();
  fillValid();
  await pickFace();
  fireEvent.click(icon("えび"));
  expect(screen.queryByRole("img", { name: "選んだ顔写真" })).toBeNull();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(lastRow(onSubmit)).toMatchObject({
    seller_face_url: null,
    seller_icon: "shrimp",
  });
});

test("選んだ顔写真は「顔写真を外す」で外せる。外したら置かず、行にも載らない", async () => {
  const { onSubmit, onUploadPhoto } = setup();
  fillValid();
  await pickFace();
  fireEvent.click(screen.getByRole("button", { name: "顔写真を外す" }));
  expect(screen.queryByRole("img", { name: "選んだ顔写真" })).toBeNull();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(lastRow(onSubmit).seller_face_url).toBeNull();
});

test("顔写真を選び直すと、2 枚目の写真が置かれる（差し替え）", async () => {
  const first = new Blob([new Uint8Array(1)], { type: "image/jpeg" });
  const second = new Blob([new Uint8Array(2)], { type: "image/jpeg" });
  const resizePhoto = vi
    .fn<Resize>()
    .mockResolvedValueOnce({ blob: first })
    .mockResolvedValueOnce({ blob: second });
  const onUploadPhoto = vi.fn<Upload>().mockResolvedValue({ url: FACE_URL });
  const onSubmit = vi.fn<Props["onSubmit"]>().mockResolvedValue({});
  render(
    <LotForm
      onSubmit={onSubmit}
      onUploadPhoto={onUploadPhoto}
      resizePhoto={resizePhoto}
      now={() => NOW}
    />,
  );
  fillValid();
  await pickFace();
  fireEvent.change(screen.getByLabelText(FACE_LABEL), {
    target: { files: [file()] },
  });
  await waitFor(() => expect(resizePhoto).toHaveBeenCalledTimes(2));
  await screen.findByRole("img", { name: "選んだ顔写真" });
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(onUploadPhoto.mock.calls[0][0]).toBe(second); // 古い 1 枚目ではない
});

test("出品だけ失敗して押し直しても、顔写真は置き直さない", async () => {
  const onSubmit = vi
    .fn<Props["onSubmit"]>()
    .mockResolvedValueOnce({ error: "失敗（テスト）" })
    .mockResolvedValueOnce({});
  const { onUploadPhoto } = setup({ onSubmit });
  fillValid();
  await pickFace();
  submit();
  await screen.findByText("失敗（テスト）");
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(onSubmit.mock.calls[1][0].seller_face_url).toBe(FACE_URL);
});

test("顔写真を置けなかったら、出品しない（入力は残す）", async () => {
  const { onSubmit } = setup({
    onUploadPhoto: vi
      .fn<Upload>()
      .mockResolvedValue({ error: "写真を置けませんでした（テスト）" }),
  });
  fillValid();
  await pickFace();
  submit();
  await screen.findByText("写真を置けませんでした（テスト）");
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole("img", { name: "選んだ顔写真" })).toBeTruthy();
});

test("出品できたら、プロフィールを端末に覚える。次の出品の初期値と「続けて出品」に入る", async () => {
  setup();
  fillValid();
  type(BOAT, "第三海幸丸");
  type(METHOD, "一本釣り");
  type(NOTE, "よろしく");
  fireEvent.click(icon("いかり"));
  submit();
  fireEvent.click(await screen.findByRole("button", { name: "続けて出品" }));
  expect((screen.getByLabelText(BOAT) as HTMLInputElement).value).toBe(
    "第三海幸丸",
  );
  expect((screen.getByLabelText(METHOD) as HTMLTextAreaElement).value).toBe(
    "一本釣り",
  );
  expect((screen.getByLabelText(NOTE) as HTMLTextAreaElement).value).toBe(
    "よろしく",
  );
  expect(icon("いかり").getAttribute("aria-pressed")).toBe("true");

  cleanup();
  setup();
  expect((screen.getByLabelText(BOAT) as HTMLInputElement).value).toBe(
    "第三海幸丸",
  );
  expect(icon("いかり").getAttribute("aria-pressed")).toBe("true");
});

test("顔写真の URL を覚え、次の出品では置き直さずに同じ顔写真を使う", async () => {
  const first = setup();
  fillValid();
  await pickFace();
  submit();
  await waitFor(() => expect(first.onSubmit).toHaveBeenCalledTimes(1));
  expect(first.onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(JSON.parse(localStorage.getItem("fishtech:seller-profile") ?? "{}"))
    .toMatchObject({ sellerFaceUrl: FACE_URL });

  cleanup();
  const second = setup();
  fillValid();
  expect(screen.getByRole("img", { name: "前回の顔写真" })).toBeTruthy();
  submit();
  await waitFor(() => expect(second.onSubmit).toHaveBeenCalledTimes(1));
  expect(second.onUploadPhoto).not.toHaveBeenCalled();
  expect(lastRow(second.onSubmit).seller_face_url).toBe(FACE_URL);
});

test("前回の顔写真を外して出品すると、端末からも消える", async () => {
  localStorage.setItem(
    "fishtech:seller-profile",
    JSON.stringify({ sellerFaceUrl: FACE_URL, sellerBoat: "第三海幸丸" }),
  );
  const { onSubmit } = setup();
  fillValid();
  fireEvent.click(screen.getByRole("button", { name: "顔写真を外す" }));
  expect(screen.queryByRole("img", { name: "前回の顔写真" })).toBeNull();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit).seller_face_url).toBeNull();
  await screen.findByRole("status");
  expect(JSON.parse(localStorage.getItem("fishtech:seller-profile") ?? "{}"))
    .toMatchObject({ sellerFaceUrl: "", sellerBoat: "第三海幸丸" });
});

test("前回の顔写真があっても、アイコンを選べば顔写真は送らない", async () => {
  localStorage.setItem(
    "fishtech:seller-profile",
    JSON.stringify({ sellerFaceUrl: FACE_URL }),
  );
  const { onSubmit } = setup();
  fillValid();
  fireEvent.click(icon("船"));
  expect(screen.queryByRole("img", { name: "前回の顔写真" })).toBeNull();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit)).toMatchObject({
    seller_face_url: null,
    seller_icon: "boat",
  });
});

test("出品に失敗したときは、プロフィールを覚えない", async () => {
  setup({ onSubmit: vi.fn<Props["onSubmit"]>().mockResolvedValue({ error: "失敗（テスト）" }) });
  fillValid();
  type(BOAT, "第三海幸丸");
  submit();
  await screen.findByText("失敗（テスト）");
  expect(localStorage.getItem("fishtech:seller-profile")).toBeNull();
});

test("接続先と合わない前回の顔写真 URL は使わない", async () => {
  localStorage.setItem(
    "fishtech:seller-profile",
    JSON.stringify({ sellerFaceUrl: FACE_URL.replace("abcdefgh", "other") }),
  );
  const { onSubmit } = setup();
  fillValid();
  expect(screen.queryByRole("img", { name: "前回の顔写真" })).toBeNull();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit).seller_face_url).toBeNull();
});

test("onUploadPhoto が無いときは、顔写真の欄を出さない（アイコンと文字は出す）", () => {
  setup({ onUploadPhoto: null });
  expect(screen.queryByLabelText(FACE_LABEL)).toBeNull();
  expect(screen.getByLabelText(BOAT)).toBeTruthy();
  expect(icon("船")).toBeTruthy();
});

test("魚の写真と顔写真は別々に選べて、別々に置かれる", async () => {
  const onUploadPhoto = vi
    .fn<Upload>()
    .mockResolvedValueOnce({ url: FISH_URL })
    .mockResolvedValueOnce({ url: FACE_URL });
  const { onSubmit } = setup({ onUploadPhoto });
  fillValid();
  fireEvent.change(screen.getByLabelText("写真（任意）"), {
    target: { files: [file()] },
  });
  await screen.findByRole("img", { name: "選んだ写真" });
  await pickFace();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(lastRow(onSubmit)).toMatchObject({
    photo_url: FISH_URL,
    seller_face_url: FACE_URL,
  });
});
