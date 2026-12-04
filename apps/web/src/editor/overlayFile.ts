const MAX_BYTES = 20 * 1024 * 1024; // wie der Server
// Safari begrenzt Canvas-Flächen auf ca. 16,7 Mio. Pixel
const MAX_PIXELS = 16_000_000;
const MAX_SIDE = 4800;

/**
 * Lageplan-Datei → hochladbares Bild. PNG/JPEG unverändert; PDF: erste Seite im Browser gerendert
 * (der Server bekommt nie ein PDF zu sehen).
 */
export async function fileToImageBlob(file: File): Promise<Blob> {
  if (file.type === 'image/png' || file.type === 'image/jpeg') {
    if (file.size > MAX_BYTES) throw new Error('too_large');
    return file;
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))
    throw new Error('type');
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ).default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(
      MAX_SIDE / Math.max(base.width, base.height),
      Math.sqrt(MAX_PIXELS / (base.width * base.height)),
    );
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) throw new Error('render');
    if (blob.size > MAX_BYTES) throw new Error('too_large');
    return blob;
  } finally {
    void task.destroy();
  }
}

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
