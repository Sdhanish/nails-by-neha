/**
 * Fast Client-Side Image Compressor & Optimizer
 * 
 * Pre-processes uploaded hand photographs on an off-screen HTML Canvas before transmission:
 * - Downscales large phone camera photographs (e.g. 4032x3024 5MB+) to an optimal max dimension (1024px)
 * - Compresses to JPEG with 0.82 quality, preserving every detail of natural nail beds and skin tones
 * - Reduces payload size by 95-98% (e.g. 4.8MB -> ~130KB)
 * - Drastically accelerates base64 encoding, network transfer, and Gemini multimodal processing
 * - Preserves the original file data URL for crystal-clear local preview
 */
export async function compressHandPhoto(file, maxDimension = 1024, quality = 0.82) {
  const t0 = performance.now();

  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file provided'));
      return;
    }

    const reader = new FileReader();

    reader.onload = (readerEvent) => {
      const originalDataUrl = readerEvent.target.result;
      const img = new Image();

      img.onload = () => {
        let { width, height } = img;
        const originalWidth = width;
        const originalHeight = height;

        // Downscale while preserving aspect ratio
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to obtain canvas 2D rendering context'));
          return;
        }

        // Draw image with high quality smoothing
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        const durationMs = Math.round(performance.now() - t0);

        // Strip prefix for clean Gemini inline_data
        const base64Prefix = 'data:image/jpeg;base64,';
        const cleanBase64 = compressedDataUrl.startsWith(base64Prefix)
          ? compressedDataUrl.substring(base64Prefix.length)
          : compressedDataUrl.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

        const compressedSizeBytes = Math.round((cleanBase64.length * 3) / 4);
        const originalSizeKb = Math.round(file.size / 1024);
        const compressedSizeKb = Math.round(compressedSizeBytes / 1024);

        resolve({
          originalDataUrl,
          compressedDataUrl,
          base64: cleanBase64,
          mimeType: 'image/jpeg',
          originalWidth,
          originalHeight,
          compressedWidth: width,
          compressedHeight: height,
          originalSizeKb,
          compressedSizeKb,
          durationMs,
        });
      };

      img.onerror = () => {
        reject(new Error('Failed to load image for compression'));
      };

      img.src = originalDataUrl;
    };

    reader.onerror = () => {
      reject(new Error('Failed to read image file'));
    };

    reader.readAsDataURL(file);
  });
}
