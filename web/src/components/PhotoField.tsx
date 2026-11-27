import type { ChangeEvent } from "react";
import { LotPhoto } from "@/components/LotPhoto";
import { Field } from "@/components/SettingsParts";
import { Button } from "@/components/ui/button";
import type { usePhotoPicker } from "@/components/usePhotoPicker";

type PickerState = ReturnType<typeof usePhotoPicker>;

// 写真を 1 枚選ぶ欄（魚の写真・顔写真で共通）。選び直す（スマホでは撮り直し）・外すができる。
// remembered は前回の顔写真の URL。選んだ写真が無いときだけ、これを出す
export function PhotoField({
  id,
  label,
  picker,
  submitting,
  previewAlt,
  previewClass,
  removeLabel,
  onChange,
  onRemove,
  remembered = "",
  rememberedNote = "前回の顔写真を使います。変えるときは、上から選び直してください。",
  rememberedAlt = "前回の顔写真",
}: {
  id: string;
  label: string;
  picker: PickerState;
  submitting: boolean;
  previewAlt: string;
  previewClass: string;
  removeLabel: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
  remembered?: string;
  rememberedNote?: string; // 覚えている写真の説明（顔写真は設定画面では「前回の」ではない）
  rememberedAlt?: string;
}) {
  const showRemembered = !picker.photo && !picker.busy && remembered !== "";
  return (
    <>
      <Field id={id} label={label} error={picker.error ?? undefined}>
        {/* capture は付けない：スマホでは「写真を撮る／ライブラリ」を選べる（撮り直しもここから） */}
        <input
          key={picker.inputKey}
          id={id}
          type="file"
          accept="image/*"
          onChange={onChange}
          disabled={submitting} // 写真を置いている間に、選び直し・取り外しをさせない
          aria-invalid={picker.error ? true : undefined}
          aria-describedby={picker.error ? `${id}-error` : undefined}
          className="w-full text-base file:mr-3 file:h-11 file:rounded-lg file:border file:border-input file:bg-background file:px-4 file:text-base file:font-medium"
        />
      </Field>
      {picker.busy && (
        <p role="status" className="text-sm text-muted-foreground">
          写真を縮めています…
        </p>
      )}
      {picker.photo && (
        <div className="flex flex-col gap-2">
          <img
            src={picker.photo.previewUrl}
            alt={previewAlt}
            className={previewClass}
          />
          <Button
            type="button"
            variant="outline"
            className="h-11 text-base"
            disabled={submitting}
            onClick={onRemove}
          >
            {removeLabel}
          </Button>
        </div>
      )}
      {showRemembered && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {rememberedNote}
          </p>
          <LotPhoto url={remembered} alt={rememberedAlt} className={previewClass} />
          <Button
            type="button"
            variant="outline"
            className="h-11 text-base"
            disabled={submitting}
            onClick={onRemove}
          >
            {removeLabel}
          </Button>
        </div>
      )}
    </>
  );
}
