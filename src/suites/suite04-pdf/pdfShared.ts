import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export {pdfjsLib};

export async function loadPdfJsDoc(bytes: Uint8Array, password?: string) {
  const copy = new Uint8Array(bytes);
  return pdfjsLib.getDocument({data: copy, password}).promise;
}

export async function renderPdfPageToCanvas(
  page: Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfJsDoc>>['getPage']>>,
  canvas: HTMLCanvasElement,
  scale = 1.4
): Promise<void> {
  const viewport = page.getViewport({scale});
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({canvas, viewport}).promise;
}

export function parsePageRange(spec: string, maxPages: number): number[] {
  const indices: number[] = [];
  for (const part of spec.split(',')) {
    const t = part.trim();
    if (!t) continue;
    if (t.includes('-')) {
      const [aStr, bStr] = t.split('-');
      const a = Math.max(1, parseInt(aStr, 10));
      const b = Math.min(maxPages, parseInt(bStr, 10));
      if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
        for (let p = a; p <= b; p++) indices.push(p - 1);
      }
    } else {
      const p = parseInt(t, 10);
      if (Number.isFinite(p) && p >= 1 && p <= maxPages) indices.push(p - 1);
    }
  }
  return [...new Set(indices)];
}
