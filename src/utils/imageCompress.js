/**
 * Client-side adaptive image compression helper using HTML5 Canvas.
 * Resizes photos to <= maxWidth x maxHeight and iteratively compresses as JPEG
 * to keep uploaded file sizes small (target <= 75 KB by default) for fast
 * loading, low bandwidth, and compact MongoDB / disk storage.
 * Compression is best-effort: if it fails, the original file/dataUrl is returned
 * so uploads can still proceed.
 */

function canvasToBlobPromise(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || null), mime, quality);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(blob);
  });
}

export async function compressImageFile(
  file,
  {
    maxWidth = 800,
    maxHeight = 800,
    quality = 0.65,
    targetMaxBytes = 75 * 1024,
    minBytesToCompress = 20 * 1024,
    preserveTransparency = false
  } = {}
) {
  const fileName = String(file && file.name ? file.name : 'image');

  if (!file || typeof file !== 'object') {
    return { file, dataUrl: '', error: 'No image file provided to read.' };
  }

  const readOriginal = () =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

  // Skip SVGs or already-tiny images under 20 KB
  const type = String(file.type || '').toLowerCase();
  if (!type.startsWith('image/') || type.includes('svg') || (file.size && file.size <= minBytesToCompress)) {
    const dataUrl = await readOriginal();
    if (!dataUrl) {
      return { file, dataUrl: '', error: `Cannot read "${fileName}". This model does not support image input.` };
    }
    return { file, dataUrl, error: null };
  }

  const srcDataUrl = await readOriginal();
  if (!srcDataUrl) {
    return { file, dataUrl: '', error: `Cannot read "${fileName}". This model does not support image input.` };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = async () => {
      try {
        const srcW = img.width;
        const srcH = img.height;
        if (!srcW || !srcH) {
          resolve({ file, dataUrl: srcDataUrl, error: null });
          return;
        }

        const outMime = preserveTransparency && type === 'image/png' ? 'image/png' : 'image/jpeg';
        const ext = outMime === 'image/png' ? 'png' : 'jpg';
        const baseName = String(file.name || 'photo').replace(/\.[^.]+$/, '');

        let curRatio = Math.min(maxWidth / srcW, maxHeight / srcH, 1);
        let bestBlob = null;

        const qualitySteps = outMime === 'image/png' ? [quality] : [quality, 0.55, 0.45, 0.35, 0.28];

        // Try quality steps, then reduce dimensions if still above targetMaxBytes
        for (let pass = 0; pass < 3; pass++) {
          const targetW = Math.max(1, Math.round(srcW * curRatio));
          const targetH = Math.max(1, Math.round(srcH * curRatio));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ file, dataUrl: srcDataUrl, error: null });
            return;
          }

          if (outMime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, targetW, targetH);
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);

          for (const q of qualitySteps) {
            const blob = await canvasToBlobPromise(canvas, outMime, q);
            if (!blob) continue;
            if (!bestBlob || blob.size < bestBlob.size) {
              bestBlob = blob;
            }
            if (blob.size <= targetMaxBytes) {
              break;
            }
          }

          if (bestBlob && bestBlob.size <= targetMaxBytes) break;
          // Stop shrinking if already compact
          if (Math.max(targetW, targetH) <= 360) break;
          curRatio *= 0.8;
        }

        if (!bestBlob || (file.size && bestBlob.size >= file.size)) {
          resolve({ file, dataUrl: srcDataUrl, error: null });
          return;
        }

        const compressedFile = new File([bestBlob], `${baseName}.${ext}`, {
          type: outMime,
          lastModified: Date.now()
        });
        const compressedDataUrl = await blobToDataUrl(bestBlob);
        resolve({
          file: compressedFile,
          dataUrl: compressedDataUrl || srcDataUrl,
          error: null
        });
      } catch {
        resolve({ file, dataUrl: srcDataUrl, error: null });
      }
    };
    img.onerror = () => resolve({ file, dataUrl: srcDataUrl, error: null });
    img.src = srcDataUrl;
  });
}
