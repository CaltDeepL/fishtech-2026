import {
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  requestDraft,
  type DraftInput,
  type DraftResult,
} from "@/lib/descriptionDraft";
import { loadSeller, saveSeller } from "@/lib/seller";
import {
  DECLINES_MIN,
  DRAFT_FIELD_MAX_LENGTH,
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

export type Props = {
  onSubmit: (row: LotInsert) => Promise<{ error?: string }>;
  onDraft?: (input: DraftInput) => Promise<DraftResult>; // テストで下書きの取得を差し替えるため
  now?: () => Date; // テストで時刻を固定するため
};

// iOS は 16px 未満の入力欄に触れると拡大するので text-base にする
const controlClass = "h-11 text-base";
const selectClass = cn(
  "w-full rounded-lg border border-input bg-transparent px-2.5 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
  controlClass,
);

const startLabel = (min: number) =>
  min === 0 ? "今すぐ" : min === 60 ? "1 時間後" : `${min} 分後`;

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
  onDraft = requestDraft,
  now = () => new Date(),
}: Props) {
  const [values, setValues] = useState<LotFormValues>(() =>
    initialValues(now(), loadSeller()),
  );
  const [errors, setErrors] = useState<LotFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const bind = (key: keyof LotFormValues) => ({
    id: key,
    value: values[key],
    onChange: (
      e: ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >,
    ) =>
      setValues((v) => ({ ...v, [key]: e.target.value })),
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
  });

  // 下書きは説明文の欄に入れるだけ。出品は出品者が直して「出品する」を押したときだけ
  async function handleDraft() {
    if (drafting) return;
    const tooLong = `下書きを作るには ${DRAFT_FIELD_MAX_LENGTH} 文字以内にしてください`;
    const found: LotFormErrors = {};
    const species = values.species.trim();
    const origin = values.origin.trim();
    if (species === "") found.species = "魚種を入れてください";
    else if (species.length > DRAFT_FIELD_MAX_LENGTH) found.species = tooLong;
    if (origin === "") found.origin = "産地を入れてください";
    else if (origin.length > DRAFT_FIELD_MAX_LENGTH) found.origin = tooLong;
    if (Object.keys(found).length > 0) {
      setErrors((e) => ({ ...e, ...found }));
      return;
    }
    if (
      values.description.trim() !== "" &&
      !window.confirm("入力済みの説明文を下書きで置き換えますか？")
    ) {
      return;
    }
    setDrafting(true);
    setDraftError(null);
    const result = await onDraft({
      species: values.species.trim(),
      method: values.method,
      origin: values.origin.trim(),
    });
    setDrafting(false);
    if ("error" in result) {
      setDraftError(result.error);
      return;
    }
    setValues((v) => ({ ...v, description: result.text }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const current = now();
    const found = validateLotForm(values, current);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    const result = await onSubmit(toLotInsert(values, current));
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
      <div className="flex flex-col gap-4">
        <p role="status" className="text-base font-medium">
          出品しました
        </p>
        <Button
          size="lg"
          className="h-11 w-full text-base"
          onClick={() => {
            setValues(initialValues(now(), loadSeller()));
            setErrors({});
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
      <Field id="seller" label="出品者（屋号）" error={errors.seller}>
        <Input
          {...bind("seller")}
          className={controlClass}
          autoComplete="organization"
        />
      </Field>
      <Field id="species" label="魚種" error={errors.species}>
        <Input
          {...bind("species")}
          className={controlClass}
          autoComplete="off"
        />
      </Field>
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
      <Field id="startPrice" label="開始価格（円）" error={errors.startPrice}>
        <Input
          {...bind("startPrice")}
          className={controlClass}
          inputMode="numeric"
        />
      </Field>
      <Field id="floorPrice" label="下限価格（円）" error={errors.floorPrice}>
        <Input
          {...bind("floorPrice")}
          className={controlClass}
          inputMode="numeric"
        />
      </Field>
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
      <Field id="declineMin" label="下がり切るまで" error={errors.declineMin}>
        <select {...bind("declineMin")} className={selectClass}>
          {DECLINES_MIN.map((m) => (
            <option key={m} value={String(m)}>
              {m} 分
            </option>
          ))}
        </select>
      </Field>

      <Field id="description" label="説明文" error={errors.description}>
        <textarea
          {...bind("description")}
          rows={5}
          disabled={drafting} // 待つ間に打った文を、返ってきた下書きで消さないため
          className={cn(selectClass, "h-auto py-2")}
          placeholder="空のままでも出品できます"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full text-base"
          disabled={drafting}
          onClick={() => void handleDraft()}
        >
          {drafting ? "下書きを作っています…" : "下書きを作る"}
        </Button>
        <p className="text-sm text-muted-foreground">
          AI が作った下書きです。内容を確かめて、直してから出品してください
        </p>
        {draftError && (
          <p role="alert" className="text-sm text-destructive">
            {draftError}
          </p>
        )}
      </Field>

      {submitError && (
        <p role="alert" className="text-sm text-destructive">
          {submitError}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        disabled={submitting}
        className="h-11 w-full text-base"
      >
        {submitting ? "送信中…" : "出品する"}
      </Button>
    </form>
  );
}
