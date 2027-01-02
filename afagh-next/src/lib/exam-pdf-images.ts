/**
 * رندر صفحه‌های PDF در مرورگر به تصویر و برش ناحیهٔ هر سؤال.
 *
 * این ماژول فقط در سمت کلاینت و داخل رویداد انتخاب فایل استفاده می‌شود (به canvas/
 * document نیاز دارد). برنامه‌ریزیِ مختصاتیِ برش در exam-pdf-layout.ts است و اینجا
 * فقط اجرای رندر + تبدیل به Blob تصویر انجام می‌شود تا آپلود از مسیر موجود media
 * توسط کامپوننت صورت گیرد.
 */
import { loadPdfjs } from './exam-pdf-text';
import type { CropPlanResult, PdfGeometry, PdfPageGeometry, PdfTextItem, QuestionCropPlan } from './exam-pdf-layout';

export interface PdfRenderOptions {
  /** مقیاس رندر (۲ = ~۱۴۴dpi برای A4) */
  scale?: number;
  /** کیفیت JPEG (۰..۱) */
  quality?: number;
  onProgress?: (done: number, total: number, label?: string) => void;
}

/** استخراج هندسهٔ آیتم‌های متنی هر صفحه برای تشخیص ستون شماره و برش. */
export async function extractPdfGeometry(file: File): Promise<PdfGeometry> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
  try {
    const pages: PdfPageGeometry[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const it of content.items as any[]) {
        if (typeof it?.str !== 'string' || !it.str) continue;
        const t = it.transform as number[];
        items.push({
          str: it.str,
          x: t[4] ?? 0,
          y: t[5] ?? 0,
          width: typeof it.width === 'number' ? it.width : 0,
          height: typeof it.height === 'number' ? it.height : 10,
        });
      }
      pages.push({ pageNumber: p, width: viewport.width, height: viewport.height, items });
      page.cleanup();
    }
    return { pages };
  } finally {
    await doc.destroy().catch(() => { /* رهاسازی */ });
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('تبدیل برش به JPEG ناموفق بود.'))),
      'image/jpeg',
      quality,
    );
  });
}

interface RenderedPage {
  canvas: HTMLCanvasElement;
  viewport: any;
}

/**
 * برش تصویری هر سؤال طبق برنامهٔ برش.
 * خروجی: آرایه‌ای هم‌تراز با plan.plans که هر عضو، لیست Blob برش‌های آن سؤال است
 * (معمولاً یک برش؛ اگر سؤال بین دو صفحه شکسته باشد دو برش).
 * پیش از برش، کادر شمارهٔ سؤال‌ها روی canvas با مستطیل سفید پوشانده می‌شود تا
 * شمارهٔ احتمالاً خرابِ طرح اصلی در تصویر نهایی نماند و شماره‌گذاری سامانه یکتا باشد.
 */
export async function renderQuestionCropBlobs(
  file: File,
  plan: CropPlanResult,
  opts: PdfRenderOptions = {},
): Promise<Blob[][]> {
  const scale = opts.scale ?? 2;
  const quality = opts.quality ?? 0.85;
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;

  const total = plan.plans.reduce((n, p) => n + p.crops.length, 0);
  let done = 0;
  const pageCache = new Map<number, RenderedPage>();

  const getPage = async (pageNumber: number): Promise<RenderedPage> => {
    const cached = pageCache.get(pageNumber);
    if (cached) return cached;
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d در دسترس نیست.');
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;

    // ماسک شمارهٔ سؤال‌های همین صفحه (مختصات PDF → پیکسل canvas).
    for (const a of plan.anchors.filter(x => x.page === pageNumber)) {
      const r = viewport.convertToViewportRectangle([a.rect.x1, a.rect.y1, a.rect.x2, a.rect.y2]) as number[];
      const x = Math.min(r[0]!, r[2]!);
      const y = Math.min(r[1]!, r[3]!);
      const w = Math.abs(r[2]! - r[0]!);
      const h = Math.abs(r[3]! - r[1]!);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    }

    page.cleanup();
    const rendered = { canvas, viewport };
    pageCache.set(pageNumber, rendered);
    return rendered;
  };

  const results: Blob[][] = plan.plans.map(() => []);
  try {
    for (const qp of plan.plans as QuestionCropPlan[]) {
      for (const crop of qp.crops) {
        const { canvas: full, viewport } = await getPage(crop.page);
        const r = viewport.convertToViewportRectangle([
          crop.rect.x1, crop.rect.y1, crop.rect.x2, crop.rect.y2,
        ]) as number[];
        const sx = Math.max(0, Math.min(r[0]!, r[2]!));
        const sy = Math.max(0, Math.min(r[1]!, r[3]!));
        const sw = Math.min(full.width - sx, Math.abs(r[2]! - r[0]!));
        const sh = Math.min(full.height - sy, Math.abs(r[3]! - r[1]!));
        const cw = Math.max(8, Math.ceil(sw));
        const ch = Math.max(8, Math.ceil(sh));
        const out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        const octx = out.getContext('2d');
        if (!octx) throw new Error('canvas برش در دسترس نیست.');
        octx.fillStyle = '#ffffff';
        octx.fillRect(0, 0, cw, ch);
        octx.drawImage(full, sx, sy, sw, sh, 0, 0, cw, ch);
        const blob = await canvasToJpeg(out, quality);
        results[qp.index]!.push(blob);
        done++;
        opts.onProgress?.(done, total, `برش سؤال ${qp.number}`);
      }
    }
    return results;
  } finally {
    await doc.destroy().catch(() => { /* رهاسازی */ });
  }
}

/** رندر کامل هر صفحهٔ PDF به یک تصویر (برای PDF اسکن‌شده/بدون ستون شماره). */
export async function renderFullPageBlobs(file: File, opts: PdfRenderOptions = {}): Promise<Blob[]> {
  const scale = opts.scale ?? 2;
  const quality = opts.quality ?? 0.82;
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise;
  const out: Blob[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas 2d در دسترس نیست.');
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      page.cleanup();
      out.push(await canvasToJpeg(canvas, quality));
      opts.onProgress?.(p, doc.numPages, `صفحهٔ ${p} از ${doc.numPages}`);
    }
    return out;
  } finally {
    await doc.destroy().catch(() => { /* رهاسازی */ });
  }
}
