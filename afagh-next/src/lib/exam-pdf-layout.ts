/**
 * برنامه‌ریزیِ برشِ سؤال‌ها از روی مختصات متن PDF — کاملاً خالص و قابل‌تست.
 *
 * چرا این ماژول جدا از رندر است: تشخیص «ستون شمارهٔ سؤال» و محاسبهٔ بازهٔ عمودی
 * هر سؤال فقط با دادهٔ هندسی (بدون DOM/canvas) انجام می‌شود تا روی نمونه‌های واقعی
 * و تست واحد قابل راستی‌آزمایی باشد. رندرِ canvas و آپلود در exam-pdf-images.ts است.
 *
 * مدل مختصات PDF: مبدأ پایین-چپ؛ y بزرگ‌تر = بالاتر در صفحه.
 */

export interface PdfTextItem {
  str: string;
  /** لبهٔ چپ آیتم (واحد PDF) */
  x: number;
  /** y خط پایه (baseline) */
  y: number;
  width: number;
  height: number;
}

export interface PdfPageGeometry {
  /** شمارهٔ صفحهٔ ۱-مبنا */
  pageNumber: number;
  width: number;
  height: number;
  items: PdfTextItem[];
}

export interface PdfGeometry {
  pages: PdfPageGeometry[];
}

/** مستطیل در مختصات PDF: y1 = پایین، y2 = بالا */
export interface PdfRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface NumberAnchor {
  page: number;
  /** شمارهٔ تشخیص‌داده‌شده از روی گلیف (فقط برای گزارش؛ شمارهٔ نمایش از ترتیب می‌آید) */
  sourceNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** کادر تقریبی گلیف شماره — برای پوشاندن با مستطیل سفید پیش از برش */
  maskRect: PdfRect;
}

export interface QuestionCrop {
  page: number;
  rect: PdfRect;
}

export interface QuestionCropPlan {
  /** اندیس ۰-مبنا در ترتیب خواندن */
  index: number;
  /** شمارهٔ نمایشی یکتا = ترتیب (نه شمارهٔ احتمالاً خرابِ فایل اصلی) */
  number: number;
  /** یک برش در حالت عادی؛ دو برش اگر سؤال بین دو صفحه شکسته باشد */
  crops: QuestionCrop[];
}

export interface CropPlanResult {
  anchors: NumberAnchor[];
  plans: QuestionCropPlan[];
  /** کادر محتوای هر صفحه (برای برش تمام‌صفحه/سرصفحه‌ها) */
  pageBounds: Record<number, PdfRect>;
}

const faToEn = (s: string): string =>
  s.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

/** آیا آیتمِ متنی، «فقط یک شمارهٔ ۱ تا ۳ رقمی» است (با جداکنندهٔ اختیاری)؟ */
export function parseBareNumber(raw: string): number | null {
  const t = faToEn(raw.trim());
  const m = t.match(/^([0-9]{1,3})\s*[.)]{0,2}\s*$/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 200 ? n : null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** کادر محتوای صفحه از روی همهٔ آیتم‌ها، با کمی حاشیه. */
export function pageContentBounds(page: PdfPageGeometry): PdfRect {
  if (!page.items.length) {
    return { x1: 18, y1: 18, x2: page.width - 18, y2: page.height - 18 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const it of page.items) {
    minX = Math.min(minX, it.x);
    maxX = Math.max(maxX, it.x + it.width);
    // y baseline است؛ صعود/نزول حروف تقریبی در نظر گرفته می‌شود.
    minY = Math.min(minY, it.y - it.height * 0.35);
    maxY = Math.max(maxY, it.y + it.height * 1.0);
  }
  return {
    x1: clamp(minX - 7, 6, page.width - 40),
    y1: clamp(minY - 5, 8, page.height - 40),
    x2: clamp(maxX + 8, 40, page.width - 6),
    y2: clamp(maxY + 6, 40, page.height - 6),
  };
}

/**
 * تشخیص ستون شمارهٔ سؤال: شماره‌ها در PDFهای رایجِ آزمون‌ساز، آیتم‌های متنیِ
 * جداگانه در یک ستون عمودیِ یکسان‌اند (مثلاً لبهٔ راست x≈561 از عرض ۵۹۵).
 * خوشهٔ x با بیشترین عضو به‌عنوان ستون شماره انتخاب می‌شود تا شمارهٔ صفحه/آیتم‌های
 * شبیه شماره (مثل «2bcd1a1ba2») که در ستون نیستند حذف شوند.
 */
export function detectNumberAnchors(geo: PdfGeometry): NumberAnchor[] {
  type Cand = NumberAnchor & { cx: number };
  const candidates: Cand[] = [];
  for (const page of geo.pages) {
    for (const it of page.items) {
      const num = parseBareNumber(it.str);
      if (num == null) continue;
      const maskRect: PdfRect = {
        x1: it.x - 2,
        y1: it.y - it.height * 0.35 - 2,
        x2: it.x + it.width + 3,
        y2: it.y + it.height * 0.95 + 2,
      };
      candidates.push({
        page: page.pageNumber,
        sourceNumber: num,
        x: it.x,
        y: it.y,
        width: it.width,
        height: it.height,
        rect: maskRect,
        maskRect,
        cx: it.x + it.width / 2,
      });
    }
  }
  if (candidates.length < 3) return [];

  // خوشه‌بندی سادهٔ x (مرکز گلیف) با آستانهٔ ۱۴ واحد.
  const sorted = [...candidates].sort((a, b) => a.cx - b.cx);
  let bestCluster: Cand[] = [];
  let cluster: Cand[] = [];
  for (const c of sorted) {
    if (!cluster.length || Math.abs(c.cx - cluster[cluster.length - 1]!.cx) <= 14) {
      cluster.push(c);
    } else {
      if (cluster.length > bestCluster.length) bestCluster = cluster;
      cluster = [c];
    }
  }
  if (cluster.length > bestCluster.length) bestCluster = cluster;
  if (bestCluster.length < 3) return [];

  const inColumn = new Set(bestCluster);
  const anchors = candidates
    .filter(c => inColumn.has(c))
    .map(({ cx: _cx, ...a }) => a)
    // ترتیب خواندن: صفحهٔ کمتر، و در هر صفحه y بالاتر (= زودتر در صفحه) اول.
    .sort((a, b) => a.page - b.page || b.y - a.y);

  // حذف موارد تکراریِ دقیقاً هم‌مکان (دو آیتم روی یک baseline).
  const dedup: NumberAnchor[] = [];
  for (const a of anchors) {
    const last = dedup[dedup.length - 1];
    if (last && last.page === a.page && Math.abs(last.y - a.y) <= 3 && last.sourceNumber === a.sourceNumber) continue;
    dedup.push(a);
  }
  return dedup;
}

/**
 * ساخت برنامهٔ برش. اگر ستون شمارهٔ معتبر پیدا نشود null برمی‌گردد تا caller
 * به حالت «یک تصویر به‌ازای هر صفحه» برگردد (PDF اسکن‌شده/چیدمان نامتعارف).
 */
export function planQuestionCrops(geo: PdfGeometry, opts?: { minAnchors?: number }): CropPlanResult | null {
  const minAnchors = opts?.minAnchors ?? 3;
  const anchors = detectNumberAnchors(geo);
  if (anchors.length < minAnchors) return null;

  const pageBounds: Record<number, PdfRect> = {};
  for (const p of geo.pages) pageBounds[p.pageNumber] = pageContentBounds(p);

  const plans: QuestionCropPlan[] = anchors.map((a, i) => {
    const bounds = pageBounds[a.page]!;
    // لبهٔ بالای برش: کمی بالاتر از کادر شمارهٔ سؤال.
    const top = clamp(a.y + a.height * 1.05 + 4, bounds.y1 + 12, bounds.y2);
    const crops: QuestionCrop[] = [];
    const next = anchors[i + 1];

    if (next && next.page === a.page) {
      // پایین برش: کمی بالاتر از بالای گلیف شمارهٔ سؤال بعدی.
      const bottom = clamp(next.y + next.height * 0.95 + 3, bounds.y1, top - 12);
      crops.push({ page: a.page, rect: { x1: bounds.x1, y1: bottom, x2: bounds.x2, y2: top } });
    } else {
      // سؤال تا پایین محتوای همین صفحه ادامه دارد.
      crops.push({ page: a.page, rect: { x1: bounds.x1, y1: bounds.y1, x2: bounds.x2, y2: top } });

      if (next && next.page > a.page) {
        // صفحه/صفحات میانیِ کامل (ادامهٔ همین سؤال چون شمارهٔ جدیدی نیست).
        for (let pp = a.page + 1; pp < next.page; pp++) {
          if (pageBounds[pp]) crops.push({ page: pp, rect: { ...pageBounds[pp]! } });
        }
        // خطوط واقعیِ بالای شمارهٔ بعدی در صفحهٔ بعد = ادامهٔ سؤال جاری.
        // برش را دقیقاً دور همین خطوط می‌بندیم تا سرصفحه/فاصلهٔ خالی وارد تصویر نشود.
        const nextPage = geo.pages.find(p => p.pageNumber === next.page);
        const headItems = (nextPage?.items ?? []).filter(it =>
          it.y > next.y + next.height * 0.9 &&
          parseBareNumber(it.str) == null,
        );
        if (headItems.length) {
          const hy1 = Math.min(...headItems.map(it => it.y - it.height * 0.35)) - 4;
          const hy2 = Math.max(...headItems.map(it => it.y + it.height * 1.0)) + 4;
          const nb = pageBounds[next.page]!;
          crops.push({
            page: next.page,
            rect: { x1: nb.x1, y1: clamp(hy1, nb.y1, nb.y2), x2: nb.x2, y2: clamp(hy2, nb.y1, nb.y2) },
          });
        }
      }
    }

    return { index: i, number: i + 1, crops };
  });

  return { anchors, plans, pageBounds };
}
