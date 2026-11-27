import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { ResizeResult } from "@/lib/photo";

// 選んだ写真（縮め済み）。previewUrl は表示用の blob: URL
export type PickedPhoto = { blob: Blob; previewUrl: string };

export type UploadPhoto = (
  blob: Blob,
) => Promise<{ url: string } | { error: string }>;

// 出品フォームの写真の欄（魚の写真・顔写真）が共通で使う、選ぶ・縮める・外す・置く（#47・#51）。
// 欄ごとに 1 つずつ使う。選び直し・外すで古い縮め処理の結果は捨て、出品だけ失敗したときは置いた写真を使い回す
export function usePhotoPicker(resize: (file: File) => Promise<ResizeResult>) {
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); // 縮めている間
  const [inputKey, setInputKey] = useState(0); // 外したあと、同じ写真をもう一度選べるように入力欄を作り直す
  const seq = useRef(0); // 続けて選んだとき、古い結果を捨てる
  const uploaded = useRef<{ blob: Blob; url: string } | null>(null);

  // blob: URL は使い終わったら解放する
  const previewUrl = photo?.previewUrl;
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clear() {
    seq.current += 1;
    uploaded.current = null;
    setPhoto(null);
    setError(null);
    setBusy(false);
    setInputKey((k) => k + 1);
  }

  // 選んだファイルを縮める。縮められたら true（呼び出し側が、顔写真を選んだらアイコンを外すのに使う）
  async function select(e: ChangeEvent<HTMLInputElement>): Promise<boolean> {
    const file = e.target.files?.[0];
    if (!file) return false;
    const mine = ++seq.current;
    uploaded.current = null;
    setPhoto(null);
    setError(null);
    setBusy(true);
    const result = await resize(file);
    if (mine !== seq.current) return false; // 外した・選び直した
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      setInputKey((k) => k + 1); // 選んだファイルを入力欄に残さない
      return false;
    }
    setPhoto({
      blob: result.blob,
      previewUrl: URL.createObjectURL(result.blob),
    });
    return true;
  }

  // 出品の直前に呼ぶ。選んだ写真があれば Storage に置いて URL を返す（置き済みなら使い回す）。
  // 写真が無ければ url: null。置けなかったら error（出品を止める）
  async function upload(
    put: UploadPhoto | undefined,
  ): Promise<{ url: string | null } | { error: string }> {
    if (!photo || !put) return { url: null };
    if (uploaded.current?.blob === photo.blob) {
      return { url: uploaded.current.url };
    }
    const up = await put(photo.blob);
    if ("error" in up) return { error: up.error };
    uploaded.current = { blob: photo.blob, url: up.url };
    return { url: up.url };
  }

  return { photo, error, busy, inputKey, select, clear, upload };
}
