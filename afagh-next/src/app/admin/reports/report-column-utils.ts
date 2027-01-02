import type { ReportColumn } from './report-helpers';
import type { ReportCat } from './report-cards';

/** تمام دسته‌های مالی — هم در فیلتر Scope و هم در فیلتر تب‌ها استفاده میشود */
export const FINANCE_CATS = new Set<ReportCat>(['finance', 'finance-tuition', 'finance-teaching', 'finance-ops']);

/**
 * ستونهایی که در جدول دیده میشوند. در فرم‌های رسمی (fqSumTa) هر ستون دو عددِ
 * انباشته دارد: ستونِ خطِ دوم (`line: 'bottom'`) داخل سلولِ ستونِ خطِ اول
 * رندر میشود، پس در _HEAD_/`_body_` ردیفِ جدا نمیگیرد.
 */
export function visibleReportColumns(cols: ReportColumn[]): ReportColumn[] {
  return cols.filter(c => c.line !== 'bottom');
}

/**
 * «جفت‌های دوخطی» را با هم پنهان/نمایان می‌کند: اگر یکی از دو ستونِ یک `pair`
 * پنهان شود، هر دو پنهان می‌شوند تا سرفصل و سلولِ دوخطی ناهم‌خوان نشود.
 */
export function expandHiddenPairs(cols: ReportColumn[], hidden: Set<string>): Set<string> {
  if (!hidden.size) return hidden;
  const out = new Set(hidden);
  for (const c of cols) {
    if (!c.pair || !hidden.has(c.key)) continue;
    for (const x of cols) if (x.pair === c.pair) out.add(x.key);
  }
  return out;
}

/**
 * ستون‌های نهاییِ نمایش با احترام به انتخابِ کاربر (بدون ستونِ خطِ دومِ pair).
 * این انتخاب هم روی جدولِ صفحه، هم چاپ و هم خروجی Excel اعمال می‌شود.
 */
export function chosenReportColumns(cols: ReportColumn[], hidden: Set<string>): ReportColumn[] {
  const h = expandHiddenPairs(cols, hidden);
  return cols.filter(c => c.line !== 'bottom' && !h.has(c.key));
}

/** کلیدِ ذخیرهٔ انتخاب ستون‌ها برای هر گزارش (پایدار بین اجراها/ورودها) */
export const REPORT_COLS_LS_PREFIX = 'afagh-report-cols:';
export const NO_COLUMNS: ReportColumn[] = [];

/** ستونِ خطِ دومِ یک pair — اگر pair نبود، undefined. */
export function pairBottomColumn(cols: ReportColumn[], pair?: string): ReportColumn | undefined {
  return pair ? cols.find(c => c.pair === pair && c.line === 'bottom') : undefined;
}

const IDENTITY_COL_KEYS = new Set([
  'studentCode', 'student_code', 'code', 'nationalCode', 'national_code',
  'name', 'fullName', 'full_name', 'studentName', 'student_name',
  'firstName', 'lastName', 'first_name', 'last_name',
]);

export function isIdentityColumn(key: string): boolean {
  return IDENTITY_COL_KEYS.has(key);
}

export function isNumericFormat(format?: string): boolean {
  return format === 'MONEY' || format === 'AMOUNT' || format === 'NUMBER' || format === 'YEAR';
}

export function looksNumericValue(value: unknown): boolean {
  const raw = String(value ?? '').trim();
  if (!raw) return false;
  // Persian/Arabic/Latin digits, separators, minus, parentheses, decimal point/slash.
  return /^[\s()\-−+٫.,٬%۰-۹٠-٩0-9/]+$/.test(raw) && /[۰-۹٠-٩0-9]/.test(raw);
}

export function isNumericCell(format: string | undefined, value: unknown): boolean {
  return isNumericFormat(format) || looksNumericValue(value);
}

/** خطای حملونقل اکشن سرور (پروکسی/OOM/پاسخ HTML) را به پیام قابل فهم تبدیل میکند. */
export function reportError(e: unknown, fallback: string): string {
  const raw = e instanceof Error ? e.message : fallback;
  if (/unexpected response|failed to fetch|networkerror|\b50[0234]\b|\b413\b/i.test(raw)) {
    return 'پاسخ سرور نامعتبر بود — احتمالاً گزارش سنگین یا اتصال قطع شد. فیلتر‌ها/ترم‌ها را محدود کنید و دوباره اجرا کنید.';
  }
  return raw;
}
