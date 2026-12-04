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
    return new Promise((resolve) => {
      // Return original if it's not an image
      if (!file.type.startsWith("image/")) {
        resolve(file);
        return;
      }

      const img = new Image();
      const url = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(url);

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

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file); // Fallback to original if canvas context fails
          return;
        }

        // Draw image onto canvas
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to WebP. Safari cannot encode WebP from a canvas and silently
        // returns PNG (far heavier): in that case encode JPEG instead.
        const baseName = file.name.replace(/\.[^/.]+$/, "");
        const toFile = (blob: Blob, ext: string, type: string) =>
          new File([blob], `${baseName}.${ext}`, { type, lastModified: Date.now() });

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file); // Fallback
              return;
            }
            if (blob.type === "image/webp") {
              resolve(toFile(blob, "webp", "image/webp"));
              return;
            }
            canvas.toBlob(
              (jpeg) => resolve(jpeg ? toFile(jpeg, "jpg", "image/jpeg") : file),
              "image/jpeg",
              quality
            );
          },
          "image/webp",
          quality
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file); // Fallback to original if loading fails
      };

      img.src = url;
    });
  }
}
