// Skip animated and high-bit-depth images rather than flattening them to one 8-bit frame.
async function canEncode(file: File) {
  if (file.type === "image/jpeg") return true;
  const header = new DataView(await file.slice(0, 65536).arrayBuffer());
  if (file.type === "image/webp") {
    // Extended WebP stores its animation flag in the VP8X chunk.
    if (header.getUint32(0) !== 0x52494646 || header.getUint32(8) !== 0x57454250) return false;
    const chunk = header.getUint32(12);
    return chunk === 0x56503820 || chunk === 0x5650384c ||
      (chunk === 0x56503858 && !(header.getUint8(20) & 2));
  }
  if (file.type !== "image/png" || header.getUint32(0) !== 0x89504e47 || header.getUint8(24) > 8) return false;
  // APNG must declare acTL before the first IDAT. Leave unusually long headers alone.
  for (let offset = 8; offset + 8 <= header.byteLength; offset += 12 + header.getUint32(offset)) {
    const type = header.getUint32(offset + 4);
    if (type === 0x6163544c || type === 0x69434350) return false; // acTL or iCCP
    if (type === 0x49444154) return true;
  }
  return false;
}

async function compress(file: File) {
  if (!await canEncode(file)) return;
  const original = await createImageBitmap(file);
  const { width, height } = original;
  // Bound display resolution before allocating a second full-size pixel buffer.
  const scale = Math.min(1, 2560 / Math.max(width, height));
  if (scale < 1) {
    const preview = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    const painter = preview.getContext("2d");
    if (!painter) return;
    painter.imageSmoothingQuality = "high";
    painter.drawImage(original, 0, 0, preview.width, preview.height);
    original.close();
    const blob = await preview.convertToBlob({ type: "image/webp", quality: .92 });
    if (blob.type === "image/webp" && blob.size && blob.size < file.size)
      return new File([blob], file.name.replace(/\.[^.]*$/, "") + ".webp", { type: blob.type });
    return;
  }
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;
  context.drawImage(original, 0, 0);
  original.close();
  const jpeg = file.type === "image/jpeg";
  const webp = await canvas.convertToBlob({ type: "image/webp", quality: jpeg ? .95 : 1 });
  if (webp.type === "image/webp" && webp.size > 0 && webp.size < file.size &&
      await matches(context, webp, jpeg)) {
    return new File([webp], file.name.replace(/\.[^.]*$/, "") + ".webp", { type: webp.type });
  }
  // Transparent edges can round differently after a WebP round trip.
  if (file.type === "image/png") {
    const png = await canvas.convertToBlob({ type: "image/png" });
    if (png.size > 0 && png.size < file.size && await matches(context, png, false))
      return new File([png], file.name, { type: png.type });
  }
}

async function matches(context: OffscreenCanvasRenderingContext2D, encoded: Blob, jpeg: boolean) {
  const { width, height } = context.canvas;
  const decoded = await createImageBitmap(encoded);
  if (decoded.width !== width || decoded.height !== height) return false;
  const strip = new OffscreenCanvas(width, 64).getContext("2d", { willReadFrequently: true });
  if (!strip) return false;
  strip.globalCompositeOperation = "copy";
  let squaredError = 0;
  for (let y = 0; y < height; y += 64) {
    const rows = Math.min(64, height - y);
    const before = context.getImageData(0, y, width, rows).data;
    strip.drawImage(decoded, 0, y, width, rows, 0, 0, width, rows);
    const after = strip.getImageData(0, 0, width, rows).data;
    for (let i = 0; i < before.length; i++) {
      const delta = before[i] - after[i];
      if (!delta) continue;
      if (!jpeg || i % 4 === 3 || Math.abs(delta) > 12) return false;
      squaredError += delta * delta;
    }
  }
  // JPEG may differ by at most two levels RMS per RGB channel on an 8-bit scale.
  return squaredError <= width * height * 3 * 4;
}

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    self.postMessage(await compress(data));
  } catch {
    self.postMessage(null);
  }
};
