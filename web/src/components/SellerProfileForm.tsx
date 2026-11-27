import { useState, type ChangeEvent, type FormEvent } from "react";
import { PhotoField } from "@/components/PhotoField";
import { Field, Group, controlClass, selectClass } from "@/components/SettingsParts";
import { usePhotoPicker } from "@/components/usePhotoPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  SELLER_BOAT_MAX_LENGTH,
  SELLER_METHOD_MAX_LENGTH,
  SELLER_NOTE_MAX_LENGTH,
  validateSellerProfile,
  type SellerProfile,
  type SellerProfileErrors,
} from "@/lib/lot";
import { isPhotoUrl, resizeToJpeg, type ResizeResult } from "@/lib/photo";
import { browserDeps } from "@/lib/photoBrowser";
import { loadSellerProfile, saveSellerProfile } from "@/lib/seller";
import { cn } from "cn";

type Props = {
  // 縮めた JPEG を Storage に置き、公開 URL かエラーを返す。渡さないと、顔写真の欄を出さない
  onUploadPhoto?: (blob: Blob) => Promise<{ url: string } | { error: string }>;
  resizePhoto?: (file: File) => Promise<ResizeResult>; // テストで差し替える
};

const defaultResize = (file: File) => resizeToJpeg(file, browserDeps);

type Status = "idle" | "saved" | "failed";

// 出品者のプロフィール（#51）を、設定画面で入力して保存する（#70）。
// 保存先は端末の localStorage（seller.ts）。出品フォームは、ここで保存した値を読んで魚のページに載せる
export function SellerProfileForm({
  onUploadPhoto,
  resizePhoto = defaultResize,
}: Props) {
  const [values, setValues] = useState<SellerProfile>(() =>
    loadSellerProfile(),
  );
  const [errors, setErrors] = useState<SellerProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const face = usePhotoPicker(resizePhoto);

  const edit = (patch: Partial<SellerProfile>) => {
    setValues((v) => ({ ...v, ...patch }));
    setStatus("idle"); // 保存した内容と食い違うので、「保存しました」は消す
  };

  const bind = (key: "sellerBoat" | "sellerMethod" | "sellerNote") => ({
    id: key,
    value: values[key],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      edit({ [key]: e.target.value }),
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
  });

  // 顔写真（選んだもの・保存済みのもの）を外す。保存すると、端末からも消える
  function removeFace() {
    face.clear();
    edit({ sellerFaceUrl: "" });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || face.busy) return;
    const found = validateSellerProfile(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setError(null);
    // 入力の検査に通ってから写真を置く。置けなければ保存しない（黙って写真なしにしない）
    const up = await face.upload(onUploadPhoto);
    if ("error" in up) {
      setSaving(false);
      setError(up.error); // 入力と写真は残す
      return;
    }
    // 顔写真：今選んだもの、無ければ保存済みの URL（自分の接続先のものだけ）
    const faceUrl =
      up.url ??
      (isPhotoUrl(values.sellerFaceUrl, import.meta.env.VITE_SUPABASE_URL)
        ? values.sellerFaceUrl
        : "");
    const ok = saveSellerProfile({
      sellerBoat: values.sellerBoat.trim(),
      sellerMethod: values.sellerMethod.trim(),
      sellerNote: values.sellerNote.trim(),
      sellerFaceUrl: faceUrl,
    });
    setSaving(false);
    setStatus(ok ? "saved" : "failed");
  }

  return (
    <form
      aria-label="出品者のプロフィール"
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      className="flex flex-col gap-4"
    >
      <Group title="出品者のプロフィール（任意）" disabled={saving}>
        <p className="text-sm text-muted-foreground">
          魚のページに出ます。出品のたびに、この端末に保存した内容が自動で入ります。
        </p>
        <Field
          id="sellerBoat"
          label={`船名（${SELLER_BOAT_MAX_LENGTH} 文字まで）`}
          error={errors.sellerBoat}
        >
          <Input
            {...bind("sellerBoat")}
            className={controlClass}
            autoComplete="off"
            placeholder="例：第三海幸丸"
          />
        </Field>
        <Field
          id="sellerMethod"
          label={`漁法のこだわり（${SELLER_METHOD_MAX_LENGTH} 文字まで）`}
          error={errors.sellerMethod}
        >
          <textarea
            {...bind("sellerMethod")}
            rows={3}
            className={cn(selectClass, "h-auto py-2")}
            placeholder="例：一本釣りで、釣ってすぐ神経締め"
          />
        </Field>
        <Field
          id="sellerNote"
          label={`ひとこと（${SELLER_NOTE_MAX_LENGTH} 文字まで）`}
          error={errors.sellerNote}
        >
          <textarea
            {...bind("sellerNote")}
            rows={3}
            className={cn(selectClass, "h-auto py-2")}
            placeholder="例：今朝の海はおだやかでした"
          />
        </Field>
        {onUploadPhoto && (
          <PhotoField
            id="facePhoto"
            label="顔写真（任意）"
            picker={face}
            submitting={saving}
            previewAlt="選んだ顔写真"
            previewClass="size-24 rounded-full bg-muted object-cover"
            removeLabel="顔写真を外す"
            onChange={(e) => void face.select(e)}
            onRemove={removeFace}
            remembered={
              isPhotoUrl(values.sellerFaceUrl, import.meta.env.VITE_SUPABASE_URL)
                ? values.sellerFaceUrl
                : ""
            }
            rememberedNote="いまの顔写真を使います。変えるときは、上から選び直してください。"
            rememberedAlt="いまの顔写真"
          />
        )}
      </Group>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {status === "saved" && (
        <p role="status" className="text-sm font-bold text-primary">
          保存しました
        </p>
      )}
      {status === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          保存できませんでした。この端末では保存が許可されていないかもしれません
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        disabled={saving || face.busy}
        className="h-12 w-full text-base font-bold"
      >
        {saving ? "保存中…" : "プロフィールを保存"}
      </Button>
    </form>
  );
}
