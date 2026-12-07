const OK = ["image/png", "image/jpeg", "image/webp"];
/** Validates and downsizes an image in the browser, returning a compact JPEG data URL (production: upload to S3 instead). */
export async function compressImage(file: File, maxSide = 960): Promise<{ url?: string; error?: string }> {
  if (!OK.includes(file.type)) return { error: "Use a PNG, JPEG or WebP image." };
  if (file.size > 8 * 1024 * 1024) return { error: "That image is over 8 MB. Choose a smaller one." };
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d"); if (!g) return { error: "Your browser can’t process images." };
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.75, 0.62, 0.5]) { const url = c.toDataURL("image/jpeg", q); if (url.length < 1.2e6) return { url }; }
    return { error: "That image is too detailed. Try a smaller one." };
  } catch { return { error: "Couldn’t read that image." }; }
}
