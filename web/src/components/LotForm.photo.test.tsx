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

const NOW = new Date(2026, 10, 15, 12, 0, 0);
const URL_OK =
  "https://abcdefgh.supabase.co/storage/v1/object/public/lot-photos/22222222-2222-4222-8222-222222222222.jpg";

const resized = new Blob([new Uint8Array(10)], { type: "image/jpeg" });

beforeEach(() => {
  // jsdom には無い
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

type Props = ComponentProps<typeof LotForm>;
type Upload = NonNullable<Props["onUploadPhoto"]>;
type Resize = NonNullable<Props["resizePhoto"]>;

function setup(
  over: {
    onSubmit?: Mock<Props["onSubmit"]>;
    onUploadPhoto?: Mock<Upload> | null; // null = 渡さない
    resizePhoto?: Mock<Resize>;
  } = {},
) {
  const onSubmit = over.onSubmit ?? vi.fn<Props["onSubmit"]>().mockResolvedValue({});
  const onUploadPhoto: Mock<Upload> | undefined =
    over.onUploadPhoto === null
      ? undefined
      : (over.onUploadPhoto ??
        vi.fn<Upload>().mockResolvedValue({ url: URL_OK }));
  const resizePhoto =
    over.resizePhoto ?? vi.fn<Resize>().mockResolvedValue({ blob: resized });
  render(
    <LotForm
      onSubmit={onSubmit}
      onUploadPhoto={onUploadPhoto}
      resizePhoto={resizePhoto}
      now={() => NOW}
    />,
  );
  return { onSubmit, onUploadPhoto, resizePhoto };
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

const photoFile = () =>
  new File([new Uint8Array(10)], "IMG_0001.HEIC", { type: "image/heic" });

async function pick() {
  const input = screen.getByLabelText("写真（任意）") as HTMLInputElement;
  fireEvent.change(input, { target: { files: [photoFile()] } });
  await screen.findByRole("img", { name: "選んだ写真" });
}

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "出品する" }));

test("アップロードの手段が無ければ、写真の欄は出ない", () => {
  setup({ onUploadPhoto: null });
  expect(screen.queryByLabelText("写真（任意）")).toBeNull();
});

test("写真の欄は画像だけを選べ、スマホではカメラも使える（capture は付けない）", () => {
  setup();
  const input = screen.getByLabelText("写真（任意）") as HTMLInputElement;
  expect(input.type).toBe("file");
  expect(input.accept).toBe("image/*");
  expect(input.multiple).toBe(false); // 1 枚だけ
  expect(input.hasAttribute("capture")).toBe(false);
});

test("写真を選ばずに出品すると、アップロードせず photo_url は null", async () => {
  const { onSubmit, onUploadPhoto } = setup();
  fillValid();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(onSubmit.mock.calls[0][0].photo_url).toBeNull();
});

test("写真を選ぶと縮めてプレビューを出し、出品で縮めた画像を送って、その URL を保存する", async () => {
  const { onSubmit, onUploadPhoto, resizePhoto } = setup();
  fillValid();
  await pick();
  expect(resizePhoto).toHaveBeenCalledTimes(1);
  expect(resizePhoto.mock.calls[0][0]).toBeInstanceOf(File);
  expect(
    screen.getByRole("img", { name: "選んだ写真" }).getAttribute("src"),
  ).toBe("blob:preview");

  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(onUploadPhoto?.mock.calls[0][0]).toBe(resized); // 元のファイルではなく、縮めたもの
  expect(onSubmit.mock.calls[0][0].photo_url).toBe(URL_OK);
  // 写真を置いてから出品する
  expect(onUploadPhoto?.mock.invocationCallOrder[0]).toBeLessThan(
    onSubmit.mock.invocationCallOrder[0],
  );
});

test("「写真を外す」でプレビューが消え、出品しても写真は送られない", async () => {
  const { onSubmit, onUploadPhoto } = setup();
  fillValid();
  await pick();
  fireEvent.click(screen.getByRole("button", { name: "写真を外す" }));
  expect(screen.queryByRole("img", { name: "選んだ写真" })).toBeNull();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(onSubmit.mock.calls[0][0].photo_url).toBeNull();
});

test("写真を縮められなかったら、理由を出して写真なしにする（そのまま出品はできる）", async () => {
  const { onSubmit, onUploadPhoto } = setup({
    resizePhoto: vi
      .fn<Resize>()
      .mockResolvedValue({ error: "読み込めません（テスト）" }),
  });
  fillValid();
  const input = screen.getByLabelText("写真（任意）");
  fireEvent.change(input, { target: { files: [photoFile()] } });
  expect(await screen.findByText("読み込めません（テスト）")).toBeTruthy();
  expect(screen.queryByRole("img", { name: "選んだ写真" })).toBeNull();
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(onSubmit.mock.calls[0][0].photo_url).toBeNull();
});

test("縮めている間は出品できない", async () => {
  let finish: (r: { blob: Blob }) => void = () => {};
  const { onSubmit } = setup({
    resizePhoto: vi
      .fn<Resize>()
      .mockReturnValue(new Promise((r) => (finish = r))),
  });
  fillValid();
  fireEvent.change(screen.getByLabelText("写真（任意）"), {
    target: { files: [photoFile()] },
  });
  const button = screen.getByRole("button", { name: "出品する" });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true));
  fireEvent.click(button);
  expect(onSubmit).not.toHaveBeenCalled();
  finish({ blob: resized });
  await waitFor(() =>
    expect((button as HTMLButtonElement).disabled).toBe(false),
  );
});

test("アップロードに失敗したら出品せず、メッセージを出し、入力と写真は残す", async () => {
  const { onSubmit } = setup({
    onUploadPhoto: vi
      .fn<Upload>()
      .mockResolvedValue({ error: "写真を送れません（テスト）" }),
  });
  fillValid();
  await pick();
  submit();
  expect(await screen.findByText("写真を送れません（テスト）")).toBeTruthy();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole("img", { name: "選んだ写真" })).toBeTruthy();
  expect(
    (screen.getByLabelText("魚種（カタカナ）") as HTMLInputElement).value,
  ).toBe("ノドグロ");
  // 出品者を覚えるのは出品できたときだけ
  expect(localStorage.getItem("fishtech:seller")).toBeNull();
});

test("入力が不正なときは、写真をアップロードしない（置きっぱなしを作らない）", async () => {
  const { onSubmit, onUploadPhoto } = setup();
  await pick(); // 写真だけ選んで、ほかは未入力
  submit();
  expect(screen.getByText("魚種を入れてください")).toBeTruthy();
  expect(onUploadPhoto).not.toHaveBeenCalled();
  expect(onSubmit).not.toHaveBeenCalled();
});

test("出品に失敗しても、アップロード済みの写真を再利用する（押し直しで増やさない）", async () => {
  const onSubmit = vi
    .fn<Props["onSubmit"]>()
    .mockResolvedValueOnce({ error: "出品できませんでした（テスト）" })
    .mockResolvedValueOnce({});
  const { onUploadPhoto } = setup({ onSubmit });
  fillValid();
  await pick();
  submit();
  await screen.findByText("出品できませんでした（テスト）");
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
  expect(onUploadPhoto).toHaveBeenCalledTimes(1);
  expect(onSubmit.mock.calls[1][0].photo_url).toBe(URL_OK);
});

test("「続けて出品」で写真も空に戻る", async () => {
  setup();
  fillValid();
  await pick();
  submit();
  fireEvent.click(await screen.findByRole("button", { name: "続けて出品" }));
  expect(screen.queryByRole("img", { name: "選んだ写真" })).toBeNull();
});

test("写真を置いている間（送信中）は、写真の選び直しと取り外しができない", async () => {
  let finish: (r: { url: string }) => void = () => {};
  const { onSubmit } = setup({
    onUploadPhoto: vi
      .fn<Upload>()
      .mockReturnValue(new Promise((r) => (finish = r))),
  });
  fillValid();
  await pick();
  submit();
  const input = screen.getByLabelText("写真（任意）") as HTMLInputElement;
  const remove = screen.getByRole("button", {
    name: "写真を外す",
  }) as HTMLButtonElement;
  await waitFor(() => expect(input.disabled).toBe(true));
  expect(remove.disabled).toBe(true);
  finish({ url: URL_OK });
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onSubmit.mock.calls[0][0].photo_url).toBe(URL_OK);
});

test("続けて 2 枚選ぶと、先に選んだ写真の結果が後から返っても、あとの写真を使う", async () => {
  const first = new Blob([new Uint8Array(1)], { type: "image/jpeg" });
  const second = new Blob([new Uint8Array(2)], { type: "image/jpeg" });
  let finishFirst: (r: { blob: Blob }) => void = () => {};
  const resizePhoto = vi
    .fn<Resize>()
    .mockReturnValueOnce(new Promise((r) => (finishFirst = r)))
    .mockResolvedValueOnce({ blob: second });
  const { onSubmit, onUploadPhoto } = setup({ resizePhoto });
  fillValid();
  const input = screen.getByLabelText("写真（任意）");
  fireEvent.change(input, { target: { files: [photoFile()] } });
  fireEvent.change(input, { target: { files: [photoFile()] } });
  await screen.findByRole("img", { name: "選んだ写真" });
  finishFirst({ blob: first }); // 古い結果が遅れて返る
  await new Promise((r) => setTimeout(r, 0));
  submit();
  await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  expect(onUploadPhoto?.mock.calls[0][0]).toBe(second);
});
