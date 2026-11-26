import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriceSuggestion } from "@/components/PriceSuggestion";
import { Proceeds } from "@/components/Proceeds";
import { SupplyDemandBoard } from "@/components/SupplyDemandBoard";
import type { Lot } from "@/lib/auction";
import { resizeToJpeg, type ResizeResult } from "@/lib/photo";
import { browserDeps } from "@/lib/photoBrowser";
import { SHIPPING_PAYERS, isShippingPayer } from "@/lib/shipping";
import { loadSeller, saveSeller } from "@/lib/seller";
import {
  DECLINES_MIN,
  DURATIONS_MIN,
  METHODS,
  START_IN_MIN,
  initialValues,
  toLotInsert,
  validateLotForm,
  type LotFormErrors,
  type LotFormValues,
  type LotInsert,
} from "@/lib/lot";
import { cn } from "cn";

type Props = {
  onSubmit: (row: LotInsert) => Promise<{ error?: string }>;
  now?: () => Date; // テストで時刻を固定するため
  // 需給ボード用。lots を渡したときだけボードを出す。boardNow は 1 秒ごとに進む表示用の時刻（値段が下がるため）
  lots?: Lot[];
  boardNow?: Date;
  // 写真（#47）。渡したときだけ、写真の欄を出す。縮めた JPEG を Storage に置き、公開 URL かエラーを返す
  onUploadPhoto?: (blob: Blob) => Promise<{ url: string } | { error: string }>;
  resizePhoto?: (file: File) => Promise<ResizeResult>; // テストで差し替える
};

// 選んだ写真（縮め済み）。previewUrl は表示用の blob: URL
type Photo = { blob: Blob; previewUrl: string };

const defaultResize = (file: File) => resizeToJpeg(file, browserDeps);

// iOS は 16px 未満の入力欄に触れると拡大するので text-base にする
const controlClass = "h-11 bg-background text-base";
const selectClass = cn(
  "w-full rounded-lg border border-input bg-transparent px-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
  controlClass,
);

const startLabel = (min: number) =>
  min === 0 ? "今すぐ" : min === 60 ? "1 時間後" : `${min} 分後`;

// 入力欄を「魚の情報」「値段」「時間」「説明」のまとまりで区切る
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-4 shadow-xs">
      <legend className="float-left mb-1 flex w-full items-center gap-2 text-sm font-bold text-primary">
        <span aria-hidden className="h-4 w-1 rounded-full bg-shu" />
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function LotForm({
  onSubmit,
  now = () => new Date(),
  lots,
  boardNow,
  onUploadPhoto,
  resizePhoto = defaultResize,
}: Props) {
  const [values, setValues] = useState<LotFormValues>(() =>
    initialValues(now(), loadSeller()),
  );
  const [errors, setErrors] = useState<LotFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false); // 縮めている間
  const [photoInputKey, setPhotoInputKey] = useState(0); // 外したあと、同じ写真をもう一度選べるように入力欄を作り直す
  const photoSeq = useRef(0); // 続けて選んだとき、古い結果を捨てる
  const uploaded = useRef<{ blob: Blob; url: string } | null>(null); // 出品だけ失敗したとき、同じ写真を置き直さない

  // blob: URL は使い終わったら解放する
  const previewUrl = photo?.previewUrl;
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function clearPhoto() {
    photoSeq.current += 1;
    uploaded.current = null;
    setPhoto(null);
    setPhotoError(null);
    setPhotoBusy(false);
    setPhotoInputKey((k) => k + 1);
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const seq = ++photoSeq.current;
    uploaded.current = null;
    setPhoto(null);
    setPhotoError(null);
    setPhotoBusy(true);
    const result = await resizePhoto(file);
    if (seq !== photoSeq.current) return; // 外した・選び直した
    setPhotoBusy(false);
    if ("error" in result) {
      setPhotoError(result.error);
      setPhotoInputKey((k) => k + 1); // 選んだファイルを入力欄に残さない
      return;
    }
    setPhoto({
      blob: result.blob,
      previewUrl: URL.createObjectURL(result.blob),
    });
  }

  const bind = (key: keyof LotFormValues) => ({
    id: key,
    value: values[key],
    onChange: (
      e: ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) => setValues((v) => ({ ...v, [key]: e.target.value })),
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
  });

  // 需給ボードと価格の目安が過去の水揚げを引く月。水揚げ時刻の月（未入力・不正なら今月）
  const landed = new Date(values.landedAt);
  const landedMonth =
    (Number.isNaN(landed.getTime()) ? now() : landed).getMonth() + 1;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || photoBusy) return;
    const current = now();
    const found = validateLotForm(values, current);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);

    // 入力の検査に通ってから写真を置く。置けなければ、出品しない（黙って写真なしにしない）
    let photoUrl: string | null = null;
    if (photo && onUploadPhoto) {
      if (uploaded.current?.blob === photo.blob) {
        photoUrl = uploaded.current.url;
      } else {
        const up = await onUploadPhoto(photo.blob);
        if ("error" in up) {
          setSubmitting(false);
          setSubmitError(up.error); // 入力と写真は残す
          return;
        }
        uploaded.current = { blob: photo.blob, url: up.url };
        photoUrl = up.url;
      }
    }

    const result = await onSubmit(toLotInsert(values, current, photoUrl));
    setSubmitting(false);
    if (result.error) {
      setSubmitError(result.error); // 入力は残す
      return;
    }
    saveSeller(values.seller.trim());
    setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border bg-card p-6 text-center shadow-xs">
        <p role="status" className="text-xl font-bold text-primary">
          出品しました
        </p>
        <Button
          size="lg"
          className="h-11 w-full text-base"
          onClick={() => {
            setValues(initialValues(now(), loadSeller()));
            setErrors({});
            clearPhoto();
            setDone(false);
          }}
        >
          続けて出品
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Group title="魚の情報">
        <Field id="seller" label="出品者（屋号）" error={errors.seller}>
          <Input
            {...bind("seller")}
            className={controlClass}
            autoComplete="organization"
          />
        </Field>
        <Field id="species" label="魚種（カタカナ）" error={errors.species}>
          <Input
            {...bind("species")}
            className={controlClass}
            autoComplete="off"
            placeholder="例：ノドグロ"
          />
        </Field>
        {lots && (
          <SupplyDemandBoard
            species={values.species}
            month={landedMonth}
            lots={lots}
            now={boardNow ?? now()}
          />
        )}
        <Field id="amountKg" label="量（kg）" error={errors.amountKg}>
          <Input
            {...bind("amountKg")}
            className={controlClass}
            inputMode="decimal"
          />
        </Field>
        <Field id="method" label="締め方" error={errors.method}>
          <select {...bind("method")} className={selectClass}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
        <Field id="origin" label="産地" error={errors.origin}>
          <Input {...bind("origin")} className={controlClass} />
        </Field>
        <Field id="landedAt" label="水揚げ時刻" error={errors.landedAt}>
          <Input
            {...bind("landedAt")}
            className={controlClass}
            type="datetime-local"
          />
        </Field>
      </Group>
      <Group title="値段">
        <PriceSuggestion
          species={values.species}
          month={landedMonth}
          amountKg={values.amountKg}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            id="startPrice"
            label="開始価格（円）"
            error={errors.startPrice}
          >
            <Input
              {...bind("startPrice")}
              className={controlClass}
              inputMode="numeric"
            />
          </Field>
          <Field
            id="floorPrice"
            label="下限価格（円）"
            error={errors.floorPrice}
          >
            <Input
              {...bind("floorPrice")}
              className={controlClass}
              inputMode="numeric"
            />
          </Field>
        </div>
        <Field
          id="shippingPayer"
          label="送料の負担"
          error={errors.shippingPayer}
        >
          <select {...bind("shippingPayer")} className={selectClass}>
            {SHIPPING_PAYERS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Proceeds
          amountKg={values.amountKg}
          startPrice={values.startPrice}
          floorPrice={values.floorPrice}
          payer={
            isShippingPayer(values.shippingPayer)
              ? values.shippingPayer
              : "seller"
          }
        />
      </Group>
      <Group title="時間">
        <div className="grid grid-cols-3 items-end gap-2">
          <Field id="startInMin" label="開始" error={errors.startInMin}>
            <select {...bind("startInMin")} className={selectClass}>
              {START_IN_MIN.map((m) => (
                <option key={m} value={String(m)}>
                  {startLabel(m)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="durationMin" label="長さ" error={errors.durationMin}>
            <select {...bind("durationMin")} className={selectClass}>
              {DURATIONS_MIN.map((m) => (
                <option key={m} value={String(m)}>
                  {m} 分
                </option>
              ))}
            </select>
          </Field>
          <Field
            id="declineMin"
            label="下がり切るまで"
            error={errors.declineMin}
          >
            <select {...bind("declineMin")} className={selectClass}>
              {DECLINES_MIN.map((m) => (
                <option key={m} value={String(m)}>
                  {m} 分
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Group>
      {onUploadPhoto && (
        <Group title="写真">
          <Field id="photo" label="写真（任意）" error={photoError ?? undefined}>
            {/* capture は付けない：スマホでは「写真を撮る／ライブラリ」を選べる */}
            <input
              key={photoInputKey}
              id="photo"
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoChange(e)}
              disabled={submitting} // 写真を置いている間に、選び直し・取り外しをさせない
              aria-invalid={photoError ? true : undefined}
              aria-describedby={photoError ? "photo-error" : undefined}
              className="w-full text-base file:mr-3 file:h-11 file:rounded-lg file:border file:border-input file:bg-background file:px-4 file:text-base file:font-medium"
            />
          </Field>
          {photoBusy && (
            <p role="status" className="text-sm text-muted-foreground">
              写真を縮めています…
            </p>
          )}
          {photo && (
            <div className="flex flex-col gap-2">
              <img
                src={photo.previewUrl}
                alt="選んだ写真"
                className="aspect-[4/3] w-full rounded-xl bg-muted object-cover"
              />
              <Button
                type="button"
                variant="outline"
                className="h-11 text-base"
                disabled={submitting}
                onClick={clearPhoto}
              >
                写真を外す
              </Button>
            </div>
          )}
        </Group>
      )}
      <Group title="説明">
        <Field
          id="description"
          label="説明文（任意）"
          error={errors.description}
        >
          <textarea
            {...bind("description")}
            rows={5}
            className={cn(selectClass, "h-auto py-2")}
            placeholder="空のままでも出品できます"
          />
        </Field>
      </Group>

      {submitError && (
        <p role="alert" className="text-sm text-destructive">
          {submitError}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        disabled={submitting || photoBusy}
        className="h-12 w-full gap-2 text-lg font-bold"
      >
        {submitting ? "送信中…" : "出品する"}
      </Button>
    </form>
  );
}
