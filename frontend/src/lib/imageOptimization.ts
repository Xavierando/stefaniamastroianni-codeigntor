/** Lunghezza massima della data URI dell'anteprima: la stessa del server (25 KB). */
const MAX_PLACEHOLDER_LENGTH = 25600;

export class ImageOptimizer {
  /**
   * Optimizes an image file by resizing it and converting to WebP.
   * @param file The original image file
   * @param maxWidth The maximum width of the optimized image
   * @param quality The quality of the WebP image (0 to 1)
   * @param options.fitLongSide Limit the longer side (not just the width) to maxWidth,
   *   so portrait photos are scaled down too
   * @returns A Promise resolving to the optimized File object
   */
  static async optimizeImage(
    file: File,
    maxWidth: number = 1920,
    quality: number = 0.8,
    options: { fitLongSide?: boolean } = {}
  ): Promise<File> {
    // Return original if it's not an image
    if (!file.type.startsWith("image/")) return file;

    const img = await ImageOptimizer.loadImage(file);
    if (!img) return file; // Fallback to original if loading fails

    let width = img.width;
    let height = img.height;

    // Calculate new dimensions while maintaining aspect ratio
    if (options.fitLongSide) {
      const longSide = Math.max(width, height);
      if (longSide > maxWidth) {
        width = Math.round((width * maxWidth) / longSide);
        height = Math.round((height * maxWidth) / longSide);
      }
    } else if (width > maxWidth) {
      height = Math.round((height * maxWidth) / width);
      width = maxWidth;
    }

    const canvas = ImageOptimizer.drawScaled(img, width, height);
    if (!canvas) return file; // Fallback to original if canvas context fails

    const blob = await ImageOptimizer.encode(canvas, quality);
    return blob ? ImageOptimizer.toFile(blob, file.name) : file;
  }

  /**
   * Anteprima sfocata: lato lungo `longSide` px, come data URI WebP (JPEG su
   * Safari). null se non si riesce a crearla o supera il limite del server.
   */
  static async createPlaceholder(
    source: Blob,
    longSide: number = 200,
    quality: number = 0.5
  ): Promise<string | null> {
    const img = await ImageOptimizer.loadImage(source);
    if (!img) return null;

    const scale = Math.min(1, longSide / Math.max(img.width, img.height));
    const canvas = ImageOptimizer.drawScaled(
      img,
      Math.max(1, Math.round(img.width * scale)),
      Math.max(1, Math.round(img.height * scale))
    );
    if (!canvas) return null;

    const blob = await ImageOptimizer.encode(canvas, quality);
    if (!blob) return null;

    const dataUrl = await ImageOptimizer.blobToDataUrl(blob);
    return dataUrl && dataUrl.length <= MAX_PLACEHOLDER_LENGTH ? dataUrl : null;
  }

  /**
   * Riquadro della galleria: la foto ridotta finché copre ancora
   * minWidth × minHeight, senza ritagli e senza mai ingrandirla.
   */
  static async createCoverThumb(
    source: Blob,
    minWidth: number = 840,
    minHeight: number = 1050,
    quality: number = 0.7
  ): Promise<File | null> {
    const img = await ImageOptimizer.loadImage(source);
    if (!img) return null;

    const scale = Math.min(1, Math.max(minWidth / img.width, minHeight / img.height));
    const canvas = ImageOptimizer.drawScaled(
      img,
      Math.round(img.width * scale),
      Math.round(img.height * scale)
    );
    if (!canvas) return null;

    const blob = await ImageOptimizer.encode(canvas, quality);
    return blob ? ImageOptimizer.toFile(blob, "riquadro") : null;
  }

  private static loadImage(source: Blob): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(source);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  private static drawScaled(
    img: HTMLImageElement,
    width: number,
    height: number
  ): HTMLCanvasElement | null {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  }

  /**
   * WebP, oppure JPEG se il browser non sa codificare WebP: Safari restituisce
   * in silenzio un PNG (molto più pesante) al posto del WebP.
   */
  private static encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.type === "image/webp") {
            resolve(blob);
            return;
          }
          canvas.toBlob((jpeg) => resolve(jpeg), "image/jpeg", quality);
        },
        "image/webp",
        quality
      );
    });
  }

  private static toFile(blob: Blob, originalName: string): File {
    const baseName = originalName.replace(/\.[^/.]+$/, "");
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    return new File([blob], `${baseName}.${ext}`, { type: blob.type, lastModified: Date.now() });
  }

  private static blobToDataUrl(blob: Blob): Promise<string | null> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  }
}
