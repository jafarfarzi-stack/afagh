/**
 * استخراج متن از PDF در مرورگر (pdfjs-dist) برای ورودی «کل آزمون در یک فایل».
 *
 * چرا سمت کلاینت: فایل اساتید حاوی محرمانهٔ آزمون است و نباید به سرور آپلود
 * شود مگر خودِ ثبت سؤال؛ اینجا فقط متن خوانده می‌شود و همان متن (بدون فایل)
 * به فرم بازمی‌گردد.
 *
 * بازسازی خطوط: روی `hasEOL` تکیه می‌کنیم و ترتیبِ آیتم‌ها را دست نمی‌زنیم،
 * چون در PDFهای فارسی ترتیب stream همان ترتیب منطقی کلمات است.
 */
/** نسخهٔ fallback اگر خواندن `pdfjs.version` از ماژول ممکن نشد؛ باید با package.json یکی بماند. */
const PDFJS_FALLBACK_VERSION = '4.10.38';

/**
 * بارگذاری یکتای pdfjs + تنظیم worker هم‌مبدأ نسخه‌پین‌شده.
 *
 * pdfjs 4.x گزینهٔ disableWorker را کلاً حذف کرده است (در منبع 4.10.38 هیچ
 * disableWorker‌ای وجود ندارد) و بدون workerSrc در همان لحظهٔ getDocument خطای
 * «No "GlobalWorkerOptions.workerSrc" specified.» می‌دهد — خطایی که در واردسازی
 * PDF روی سایت زنده دیده شد. worker را same-origin و نسخه‌پین‌شده از
 * public/vendor سرو می‌کنیم تا:
 *   ۱) با CSP فعلی که worker-src را به default-src 'self' محدود کرده سازگار باشد؛
 *   ۲) در build مستقل Docker (که فقط public/ و .next/static را کپی می‌کند) موجود باشد؛
 *   ۳) با نسخهٔ دقیق pdfjsِ نصب‌شده هم‌نسخه باشد (ناسازگاری API کارگر/هسته پیش نیاید).
 * نسخهٔ مسیر از خود ماژول خوانده می‌شود تا با ارتقای pdfjs مسیر هم به‌روز شود؛
 * فایل worker متناظر باید در public/vendor/pdfjs/<version>/ باشد (گارد:
 * tests/pdf-worker-vendor.test.ts).
 */
export async function loadPdfjs(): Promise<any> {
  // buildِ legacy: سازگاری بیشتر با محیط سرور/Turbopack.
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions) {
    const version = pdfjs.version || PDFJS_FALLBACK_VERSION;
    pdfjs.GlobalWorkerOptions.workerSrc = `/vendor/pdfjs/${version}/pdf.worker.min.mjs`;
  }
  return pdfjs;
}

export async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await loadPdfjs();

  const data = new Uint8Array(await file.arrayBuffer());
  const task = (pdfjs as any).getDocument({ data, isEvalSupported: false, useSystemFonts: true });
  const doc = await task.promise;
  try {
    const maxPages = Math.min(doc.numPages, 40);
    const out: string[] = [];
    for (let p = 1; p <= maxPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      let line = '';
      for (const item of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
        if (typeof item?.str !== 'string') continue;
        line += item.str;
        if (item.hasEOL) { out.push(line.trim()); line = ''; }
      }
      if (line.trim()) out.push(line.trim());
      out.push(''); // جداکنندهٔ صفحه: سؤالِ دوصفحه‌ای نباید در هم ادغام شود
      page.cleanup();
    }
    if (doc.numPages > maxPages) out.push('', `<!-- truncated after ${maxPages} pages -->`);
    // سقف صفحات برای جلوگیری از گیرکردن روی PDFهای حجیم/مشکوک
    return normalizeExtractedText(out.join('\n'));
  } finally {
    await doc.destroy().catch(() => { /* رهاسازی سند */ });
  }
}

// ═══════════════════════════════════════════════════════════════
//  اصلاح متنِ فارسیِ استخراج‌شده
//
//  دو مشکل واقعی در PDFهای فارسی:
//   ۱) «حروف ارائه‌شده» (Presentation Forms مثل ﻁ، ﺎ) به‌جای حروف معمولی.
//   ۲) برخی مولدکننده‌ها متن را به‌ترتیبِ بصری (معکوس) می‌نویسند؛ خروجی
//      pdfjs هم «قﺎﻓآ یﻫﺎگﺸﻧدا» می‌شود به‌جای «آفاق دانشگاه».
//
//  راه‌حل: هر خط جداگانه تصمیم می‌گیرد — نسخهٔ همان‌طور که هست و نسخهٔ
//  بازچینی‌شده با «امتیاز واژه‌های کلیدی» (کلِ واژه، نه زیررشتهٔ فاصله‌دار)
//  مقایسه می‌شوند و بهتری نگه داشته می‌شود. تصمیم خط‌به‌خط است چون یک PDF
//  می‌تواند سرصفحهٔ منطقی و متنِ بصری با هم داشته باشد؛ خطوط بی‌طرف (ریاضی،
//  نام‌خصوص، بدون واژهٔ کلیدی) دست‌نخورده می‌مانند.
// ═══════════════════════════════════════════════════════════════

/** حروف/نشانه‌های عربی-فارسی (ارقام جداگانه طبقه‌بندی نمی‌شوند تا جابه‌جا نشوند) */
const AR_CHARS = '[\\u0621-\\u064A\\u0640\\u066E-\\u06D3\\u06FA-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF\\u060C\\u061B\\u061F\\u200C\\u200D\\u200E\\u200F]';
const AR_RE = new RegExp(AR_CHARS);
const RUN_RE = new RegExp(`${AR_CHARS}+|[^\\u0621-\\u064A\\u0640\\u066E-\\u06D3\\u06FA-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF\\u060C\\u061B\\u061F\\u200C\\u200D\\u200E\\u200F]+`, 'g');

/**
 * واژه‌های کلیدی فارسی (کلِ واژه، با املاهای رایج) — حوزهٔ درس/دانشگاه/آزمون.
 * امتیاز = تعداد واژه‌های منطبق روی کل‌های خط؛ بنابراین متنِ منطقی در برابر
 * متنِ بصریِ معکوس امتیاز بسیار بیشتری می‌گیرد و «و»/«را»ی اتفاقی هم خطِ
 * درست را به اشتباه نمی‌اندازد.
 */
const KEY_TOKENS = new Set([
  'و', 'در', 'به', 'از', 'برای', 'این', 'آن', 'با', 'یک', 'را', 'که', 'یا', 'اگر', 'چند', 'همه', 'شما',
  'شود', 'نیست', 'ندارد', 'شده', 'های', 'می', 'کنید', 'میکنید', 'میشود', 'باید', 'دارد', 'وجود',
  'کار', 'کاربری', 'ورود', 'سامانه', 'دانشگاه', 'دانشگاهی', 'استاد', 'استادان', 'آموزش', 'آموزشی',
  'نمره', 'نمرات', 'حضور', 'غیاب', 'برنامه', 'هفتگی', 'تاریخ', 'صادر', 'کلاس', 'امتحان', 'آزمون',
  'پرسنلی', 'کد', 'ملی', 'حساب', 'حسابها', 'انتخاب', 'تدریس', 'درس', 'گروه', 'سؤال', 'سوال',
  'پاسخ', 'گزینه', 'صحیح', 'نادرست', 'بارگذاری', 'برگه', 'زمان', 'شروع', 'پایان', 'دقیقه', 'تصویر',
  'فایل', 'متن', 'لطفا', 'نمایش', 'مشاهده', 'ثبت', 'ویرایش', 'حذف', 'جستجو', 'وضعیت', 'ارسال',
  'نمره‌دهی', 'تصحیح', 'پایش', 'اعتراض', 'بازبینی', 'توضیح', 'عنوان', 'شماره', 'محاسبه', 'خودکار',
]);

/** امتیاز خط = واژه‌های منطبقِ کل (پس از نرمال‌سازی) */
function scoreFa(s: string): number {
  const tokens = s.split(/[\s«»()[\]{}،,:;·—.؟!?"'•]+/).filter(Boolean);
  let n = 0;
  for (const t of tokens) if (KEY_TOKENS.has(t)) n++;
  return n;
}

/** بازچینی یک خطِ بصری: ترتیب بخش‌ها برعکس شود و حروف داخل هر بخش عربی هم */
function reverseVisualLine(line: string): string {
  const runs = line.match(RUN_RE) ?? [line];
  return runs.reverse().map(r => (AR_RE.test(r[0]!) ? [...r].reverse().join('') : r)).join('');
}

/**
 * پاک‌سازی متنِ استخراج‌شده: تبدیل حروف ارائه‌شده به حروف معمولی و در صورت نیاز
 * بازگرداندن ترتیبِ بصری به ترتیبِ منطقی — تصمیم برای هر خط جداگانه.
 */
export function normalizeExtractedText(text: string): string {
  if (!AR_RE.test(text)) return text.normalize('NFKC');
  return text.split('\n').map(line => {
    if (!line.trim() || !AR_RE.test(line)) return line.normalize('NFKC');
    const cur = line.normalize('NFKC'); // حروف ارائه‌شده اول حل می‌شوند
    const rev = reverseVisualLine(cur);
    return scoreFa(rev) > scoreFa(cur) ? rev : cur;
  }).join('\n');
}

/** آیا متنِ استخراج‌شده واقعاً متن است (نه بایتِ بی‌معنای PDF اسکن‌شده)؟ */
export function looksLikeReadableText(text: string): boolean {
  const compact = text.replace(/\s+/g, '');
  if (compact.length < 20) return false;
  const good = (compact.match(/[؀-ۿa-zA-Z0-9.,;:!?()[\]{}«»"'\-+*/%=_]/g) ?? []).length;
  return good / compact.length >= 0.7;
}
