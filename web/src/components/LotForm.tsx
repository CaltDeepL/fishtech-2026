import {
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LotPhoto } from "@/components/LotPhoto";
import { PriceSuggestion } from "@/components/PriceSuggestion";
import { Proceeds } from "@/components/Proceeds";
import { SupplyDemandBoard } from "@/components/SupplyDemandBoard";
import { usePhotoPicker } from "@/components/usePhotoPicker";
import type { Lot } from "@/lib/auction";
import { isPhotoUrl, resizeToJpeg, type ResizeResult } from "@/lib/photo";
import { browserDeps } from "@/lib/photoBrowser";
import { SHIPPING_PAYERS, isShippingPayer } from "@/lib/shipping";
import {
  loadSeller,
  loadSellerProfile,
  saveSeller,
  saveSellerProfile,
} from "@/lib/seller";
import { SELLER_ICONS } from "@/lib/sellerIcon";
import {
  DECLINES_MIN,
  DURATIONS_MIN,
  METHODS,
  SELLER_BOAT_MAX_LENGTH,
  SELLER_METHOD_MAX_LENGTH,
  SELLER_NOTE_MAX_LENGTH,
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
  // 写真（#47）と、出品者の顔写真（#51）。渡したときだけ、写真の欄を出す。縮めた JPEG を Storage に置き、公開 URL かエラーを返す
  onUploadPhoto?: (blob: Blob) => Promise<{ url: string } | { error: string }>;
  resizePhoto?: (file: File) => Promise<ResizeResult>; // テストで差し替える
};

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

type PickerState = ReturnType<typeof usePhotoPicker>;

// 写真を 1 枚選ぶ欄（魚の写真・顔写真で共通）。選び直す（スマホでは撮り直し）・外すができる。
// remembered は前回の顔写真の URL。選んだ写真が無いときだけ、これを出す
function PhotoField({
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
            前回の顔写真を使います。変えるときは、上から選び直してください。
          </p>
          <LotPhoto url={remembered} alt="前回の顔写真" className={previewClass} />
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

export function LotForm({
  onSubmit,
  now = () => new Date(),
  lots,
  boardNow,
  onUploadPhoto,
  resizePhoto = defaultResize,
}: Props) {
  const [values, setValues] = useState<LotFormValues>(() =>
    initialValues(now(), loadSeller(), loadSellerProfile()),
  );
  const [errors, setErrors] = useState<LotFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fish = usePhotoPicker(resizePhoto); // 魚の写真（#47）
  const face = usePhotoPicker(resizePhoto); // 出品者の顔写真（#51）

  // 顔写真を選んだらアイコンを外す（どちらか一方）
  async function handleFaceChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = await face.select(e);
    if (picked) setValues((v) => ({ ...v, sellerIcon: "" }));
  }

  // 顔写真（選んだもの・前回のもの）を外す。外したあと出品に成功すると、前回の URL も端末から消える
  function removeFace() {
    face.clear();
    setValues((v) => ({ ...v, sellerFaceUrl: "" }));
  }

  // アイコンを選ぶ（もう一度押すと外す）。選んだら顔写真を外す
  function toggleIcon(key: string) {
    setValues((v) => ({ ...v, sellerIcon: v.sellerIcon === key ? "" : key }));
    if (values.sellerIcon !== key) removeFace();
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
    if (submitting || fish.busy || face.busy) return;
    const current = now();
    const found = validateLotForm(values, current);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);

    // 入力の検査に通ってから写真を置く。置けなければ、出品しない（黙って写真なしにしない）
    const fishUp = await fish.upload(onUploadPhoto);
    if ("error" in fishUp) {
      setSubmitting(false);
      setSubmitError(fishUp.error); // 入力と写真は残す
      return;
    }
    const faceUp = await face.upload(onUploadPhoto);
    if ("error" in faceUp) {
      setSubmitting(false);
      setSubmitError(faceUp.error);
      return;
    }
    // 顔写真：今選んだもの、無ければ前回の URL（自分の接続先のものだけ）。アイコンを選んでいれば顔写真は無い
    const faceUrl =
      values.sellerIcon !== "" || !onUploadPhoto
        ? null
        : (faceUp.url ??
          (isPhotoUrl(values.sellerFaceUrl, import.meta.env.VITE_SUPABASE_URL)
            ? values.sellerFaceUrl
            : null));
    const photoUrl = fishUp.url;

    const result = await onSubmit(
      toLotInsert(values, current, photoUrl, faceUrl),
    );
    setSubmitting(false);
    if (result.error) {
      setSubmitError(result.error); // 入力は残す
      return;
    }
    saveSeller(values.seller.trim());
    saveSellerProfile({
      sellerBoat: values.sellerBoat.trim(),
      sellerMethod: values.sellerMethod.trim(),
      sellerNote: values.sellerNote.trim(),
      sellerIcon: faceUrl === null ? values.sellerIcon : "",
      sellerFaceUrl: faceUrl ?? "", // 外したときは、前回の URL を端末から消す
    });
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
            setValues(
              initialValues(now(), loadSeller(), loadSellerProfile()),
            );
            setErrors({});
            fish.clear();
            face.clear();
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
          <PhotoField
            id="photo"
            label="写真（任意）"
            picker={fish}
            submitting={submitting}
            previewAlt="選んだ写真"
            previewClass="aspect-[4/3] w-full rounded-xl bg-muted object-cover"
            removeLabel="写真を外す"
            onChange={(e) => void fish.select(e)}
            onRemove={fish.clear}
          />
        </Group>
      )}
      <Group title="出品者のプロフィール（任意）">
        <p className="text-sm text-muted-foreground">
          魚のページに出ます。次の出品でも、この端末に覚えて自動で入ります。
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
        <div
          role="group"
          aria-labelledby="sellerIcon-label"
          className="flex flex-col gap-1.5"
        >
          <span id="sellerIcon-label" className="text-sm font-medium">
            顔写真の代わりのアイコン（任意）
          </span>
          <div className="flex flex-wrap gap-2">
            {SELLER_ICONS.map(({ key, emoji, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={values.sellerIcon === key}
                aria-label={label}
                disabled={submitting}
                onClick={() => toggleIcon(key)}
                className={cn(
                  "flex size-12 items-center justify-center rounded-full border text-2xl",
                  values.sellerIcon === key
                    ? "border-shu bg-shu/10 ring-2 ring-shu"
                    : "bg-background",
                )}
              >
                <span aria-hidden>{emoji}</span>
              </button>
            ))}
          </div>
          {errors.sellerIcon && (
            <p role="alert" className="text-sm text-destructive">
              {errors.sellerIcon}
            </p>
          )}
        </div>
        {onUploadPhoto && (
          <PhotoField
            id="facePhoto"
            label="顔写真（任意。選ぶとアイコンは外れます）"
            picker={face}
            submitting={submitting}
            previewAlt="選んだ顔写真"
            previewClass="size-24 rounded-full bg-muted object-cover"
            removeLabel="顔写真を外す"
            onChange={(e) => void handleFaceChange(e)}
            onRemove={removeFace}
            remembered={
              values.sellerIcon === "" ? values.sellerFaceUrl : ""
            }
          />
        )}
      </Group>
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
        disabled={submitting || fish.busy || face.busy}
        className="h-12 w-full gap-2 text-lg font-bold"
      >
        {submitting ? "送信中…" : "出品する"}
      </Button>
    </form>
  );
}
