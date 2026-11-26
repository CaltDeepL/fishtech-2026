import { useEffect, useState } from "react";
import QRCode from "qrcode";

// 外部サービスは使わず、端末の中で QR（SVG）を作る。会場の Wi-Fi が不安定でも出る
export function QrPanel({ url, label }: { url: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" })
      .then((svg) => {
        if (alive) setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
      })
      .catch((e: unknown) => {
        console.error("QR の生成に失敗", e);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [url]);

  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border bg-white p-3">
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          QR を作れませんでした。下の URL を使ってください
        </p>
      ) : (
        <img
          src={src ?? undefined}
          alt={`${label}の QR コード`}
          className="size-72 max-w-full"
        />
      )}
      <p className="break-all text-center text-xs text-muted-foreground">
        {url}
      </p>
    </div>
  );
}
