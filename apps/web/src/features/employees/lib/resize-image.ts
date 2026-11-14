/** The longest side of an uploaded photo, in pixels. Terminals and lists never need more. */
const MAX_SIDE = 480;
const QUALITY = 0.85;

/** Shrinks a chosen picture to a small JPEG in the browser, so uploads stay far below the 1 MB limit. */
export async function resizeToJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot process images.");
  context.fillStyle = "#ffffff"; // PNGs with transparency would otherwise turn black
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read this image."))), "image/jpeg", QUALITY)
  );
}
