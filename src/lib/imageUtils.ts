/**
 * Client-side image compressor to protect Firestore 1 MiB document limits
 * and Firebase Spark 1 GiB storage / 10 GiB monthly egress quotas.
 */
export const compressImageToDataUrl = (
  file: File,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    maxChars?: number;
  }
): Promise<string> => {
  const maxWidth = options?.maxWidth ?? 600;
  const maxHeight = options?.maxHeight ?? 600;
  const initialQuality = options?.quality ?? 0.72;
  const maxChars = options?.maxChars ?? 120_000; // ~90 KB binary

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Invalid image file data'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const ratio = Math.min(1, maxWidth / (img.width || 1), maxHeight / (img.height || 1));
        let targetW = Math.max(1, Math.round(img.width * ratio));
        let targetH = Math.max(1, Math.round(img.height * ratio));

        const render = (w: number, h: number, q: number): string => {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas 2D context unavailable');
          // Fill white background so transparent PNGs convert cleanly to lightweight JPEG
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', q);
        };

        try {
          let result = render(targetW, targetH, initialQuality);
          let quality = initialQuality;

          // Step quality down until comfortably under maxChars
          while (result.length > maxChars && quality > 0.35) {
            quality = Math.max(0.35, quality - 0.12);
            result = render(targetW, targetH, quality);
          }

          // Shrink dimensions progressively if still larger than maxChars
          while (result.length > maxChars && targetW > 160 && targetH > 160) {
            targetW = Math.max(120, Math.round(targetW * 0.72));
            targetH = Math.max(120, Math.round(targetH * 0.72));
            result = render(targetW, targetH, 0.52);
          }

          resolve(result);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to compress image'));
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
};
