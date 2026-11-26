import type { PhotoDeps } from "./photo.ts";

// 既定：createImageBitmap で読み、canvas に描いて JPEG にする
export const browserDeps: PhotoDeps = {
  decode: async (file) => {
    // 撮影時の向き（EXIF）を見た目に反映して読む
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    return {
      width: bitmap.width,
      height: bitmap.height,
      source: bitmap,
      close: () => bitmap.close(),
    };
  },
  encode: (source, width, height, quality) =>
    new Promise((resolve) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      // 透明な画像（PNG など）が JPEG で黒くならないよう、白で塗ってから描く
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(source as CanvasImageSource, 0, 0, width, height);
      canvas.toBlob(resolve, "image/jpeg", quality);
    }),
};
