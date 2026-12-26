export function isPdfFile(file: { name: string; type: string }) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/** Yalnızca tarayıcıda çalışır: büyük fotoğrafları yüklemeden önce küçültür. */
export async function compressImage(file: File) {
  if (
    isPdfFile(file) ||
    !file.type.startsWith("image/") ||
    file.type.includes("heic") ||
    file.type.includes("heif")
  ) {
    return file;
  }

  const bitmap = await createImageBitmap(file);
  const maxEdge = 2600;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob) {
    return file;
  }
  return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), {
    type: "image/jpeg",
  });
}
