import { useState, type FormEvent } from "react";
import { Field, Group, controlClass, selectClass } from "@/components/SettingsParts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadRegion, saveRegion, type BuyerCheck } from "@/lib/buyer";
import {
  REGIONS,
  isRegion,
  regionLabel,
  type Region,
} from "@/lib/shipping";

type Props = {
  ariaLabel: string;
  title: string;
  nameId: string;
  regionId: string;
  nameLabel: string;
  nameHint: string;
  namePlaceholder: string;
  nameAutoComplete: string;
  maxLength: number;
  initialName: string;
  validate: (raw: string) => BuyerCheck;
  saveName: (name: string) => boolean; // 書けたら true
};

type Status = "idle" | "saved" | "failed";

// 設定画面の「名前と届け先」。業者版（屋号）と消費者版（ニックネーム）で共通。
// 保存先は端末の localStorage（buyer.ts）。買う画面は、ここで保存した値を読む
export function NameRegionForm({
  ariaLabel,
  title,
  nameId,
  regionId,
  nameLabel,
  nameHint,
  namePlaceholder,
  nameAutoComplete,
  maxLength,
  initialName,
  validate,
  saveName,
}: Props) {
  const [name, setName] = useState(initialName);
  const [region, setRegion] = useState<Region>(loadRegion);
  const [error, setError] = useState<string | undefined>();
  const [status, setStatus] = useState<Status>("idle");

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const check = validate(name);
    if (!check.ok) {
      setError(check.error);
      setStatus("idle");
      return;
    }
    setError(undefined);
    const ok = saveName(check.buyer) && saveRegion(region);
    if (ok) setName(check.buyer); // 前後の空白を取った値を見せる
    setStatus(ok ? "saved" : "failed");
  }

  return (
    <form
      aria-label={ariaLabel}
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-col gap-4"
    >
      <Group title={title}>
        <Field id={nameId} label={nameLabel} hint={nameHint} error={error}>
          <Input
            id={nameId}
            value={name}
            maxLength={maxLength}
            placeholder={namePlaceholder}
            autoComplete={nameAutoComplete}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${nameId}-error` : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setStatus("idle"); // 保存した内容と食い違うので、「保存しました」は消す
            }}
            className={controlClass}
          />
        </Field>
        <Field id={regionId} label="届け先の地域" hint="送料の目安と、買ったときの届け先に使います">
          <select
            id={regionId}
            value={region}
            onChange={(e) => {
              if (!isRegion(e.target.value)) return;
              setRegion(e.target.value);
              setStatus("idle");
            }}
            className={selectClass}
          >
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {regionLabel(r)}
              </option>
            ))}
          </select>
        </Field>
      </Group>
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
      <Button type="submit" size="lg" className="h-12 w-full text-base font-bold">
        保存
      </Button>
    </form>
  );
}
