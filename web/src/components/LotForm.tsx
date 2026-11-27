import {
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhotoField } from "@/components/PhotoField";
import { PriceSuggestion } from "@/components/PriceSuggestion";
import { Proceeds } from "@/components/Proceeds";
import { SettingsSummary } from "@/components/SettingsSummary";
import { SupplyDemandBoard } from "@/components/SupplyDemandBoard";
import { usePhotoPicker } from "@/components/usePhotoPicker";
import type { Lot } from "@/lib/auction";
import { BRANDS } from "@/lib/brand";
import { isPhotoUrl, resizeToJpeg, type ResizeResult } from "@/lib/photo";
import { browserDeps } from "@/lib/photoBrowser";
import { SHIPPING_PAYERS, isShippingPayer } from "@/lib/shipping";
import { loadBuyer } from "@/lib/buyer";
import { BUSINESS_SETTINGS_PATH } from "@/lib/route";
import { loadSellerProfile } from "@/lib/seller";
import {
  DECLINES_MIN,
  DURATIONS_MIN,
  METHODS,
  START_IN_MIN,
  PORTIONS,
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

const portionsLabel = (n: number) => (n === 1 ? "分けない（1）" : `${n} つに分ける`);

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
    initialValues(now(), loadBuyer(), loadSellerProfile()),
  );
  const [errors, setErrors] = useState<LotFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fish = usePhotoPicker(resizePhoto); // 魚の写真（#47）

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
    if (submitting || fish.busy) return;
    const current = now();
    const found = validateLotForm(values, current);
    setErrors(found);
    setSubmitError(null); // 前回のメッセージを残さない
    if (Object.keys(found).length > 0) {
      // 屋号とプロフィールは設定画面で直す。この画面には欄が無いので、出品できない理由を伝える
      if (found.seller) {
        setSubmitError(
          "屋号・店名が未設定か、長すぎます。設定画面で直してから出品してください",
        );
      } else if (found.sellerBoat || found.sellerMethod || found.sellerNote) {
        setSubmitError(
          "設定画面の出品者のプロフィールが長すぎます。設定で直してから出品してください",
        );
      }
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    // 入力の検査に通ってから写真を置く。置けなければ、出品しない（黙って写真なしにしない）
    const fishUp = await fish.upload(onUploadPhoto);
    if ("error" in fishUp) {
      setSubmitting(false);
      setSubmitError(fishUp.error); // 入力と写真は残す
      return;
    }
    // 顔写真は設定画面（#70）で置いたもの。自分の接続先の URL だけを使う
    const faceUrl = isPhotoUrl(
      values.sellerFaceUrl,
      import.meta.env.VITE_SUPABASE_URL,
    )
      ? values.sellerFaceUrl
      : null;
    const photoUrl = fishUp.url;

    const result = await onSubmit(
      toLotInsert(values, current, photoUrl, faceUrl),
    );
    setSubmitting(false);
    if (result.error) {
      setSubmitError(result.error); // 入力は残す
      return;
    }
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
              initialValues(now(), loadBuyer(), loadSellerProfile()),
            );
            setErrors({});
            fish.clear();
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
        {values.seller.trim() !== "" ? (
          <SettingsSummary
            href={BUSINESS_SETTINGS_PATH}
            linkLabel="設定で変える"
          >
            出品者：{values.seller.trim()}
          </SettingsSummary>
        ) : (
          <SettingsSummary
            href={BUSINESS_SETTINGS_PATH}
            linkLabel="設定で入れる"
            warn
          >
            出品するには、屋号・店名が必要です
          </SettingsSummary>
        )}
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
        <Field
          id="brand"
          label="ブランド（任意・出品者の申告として出ます）"
          error={errors.brand}
        >
          <select {...bind("brand")} className={selectClass}>
            <option value="">なし</option>
            {BRANDS.map((b) => (
              <option key={b.code} value={b.code}>
                {b.label}
              </option>
            ))}
          </select>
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
      <Group title="売れ残ったとき">
        <Field id="portions" label="分ける数" error={errors.portions}>
          <select {...bind("portions")} className={selectClass}>
            {PORTIONS.map((n) => (
              <option key={n} value={String(n)}>
                {portionsLabel(n)}
              </option>
            ))}
          </select>
        </Field>
        <p className="text-sm text-muted-foreground">
          競りが売れ残ったら、終了後 30
          分のあいだ、消費者が小分けを 1 つずつ先着で買えます。重さと値段は均等に割ります（業者の競りは、これまでどおり丸ごと・先着 1 人です）。
        </p>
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
        disabled={submitting || fish.busy}
        className="h-12 w-full gap-2 text-lg font-bold"
      >
        {submitting ? "送信中…" : "出品する"}
      </Button>
    </form>
  );
}
