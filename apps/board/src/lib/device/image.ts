/** Long enough to stay sharp on a projector. */
const MAX_SIDE_PX = 1600;
/** localStorage holds about five million characters, for the whole board. */
const MAX_DATA_URL_LENGTH = 700_000;

export type PreparedImage = { src: string; proportions: number };

function encode(canvas: HTMLCanvasElement, quality: number) {
  const webp = canvas.toDataURL("image/webp", quality);
  if (webp.startsWith("data:image/webp")) return webp;

  // Safari answers with PNG, which is far too large for photos. JPEG has no
  // transparency, so transparent parts turn white instead of black.
  const context = canvas.getContext("2d")!;
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/** Shrinks a picture until it fits in the browser's storage. */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const url = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    // SVG files may lack a size.
    const width = image.naturalWidth || 800;
    const height = image.naturalHeight || 600;
    let scale = Math.min(1, MAX_SIDE_PX / Math.max(width, height));

    for (;;) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);

      const src = encode(canvas, 0.85);
      if (src.length <= MAX_DATA_URL_LENGTH || scale < 0.05) {
        return { src, proportions: width / height };
      }
      scale *= 0.8;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
