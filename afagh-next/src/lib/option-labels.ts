/**
 * برچسب‌های فارسی گزینه‌ها در رابط کاربری (الف، ب، ج، د، ه، و، ز، ح)
 * در برابر کلیدهای کاننیک A..H که در بانک و تصحیح ذخیره می‌شوند.
 *
 * ذخیرهٔ داخلی همچنان A..H است تا سؤال‌های قدیمی و موتور تصحیح دست‌نخورده بمانند؛
 * تنها نمایش و ورودی استاد به حروف فارسی تبدیل می‌شود و هر دو فرمت پذیرفته می‌شود.
 */
import { norm } from '@/lib/migration/normalize';

export const PERSIAN_OPTION_LETTERS = ['الف', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح'] as const;
export const CANONICAL_OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
/** حداکثر تعداد گزینه در موتور طرح سؤال و قالب (الف تا ز). */
export const MAX_AUTHORING_OPTIONS = 7;

const TOKEN_TO_INDEX: Record<string, number> = {
  a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: 7,
  'الف': 0, 'آ': 0, 'أ': 0, 'إ': 0, 'ا': 0, 'ب': 1, 'ج': 2, 'د': 3,
  'ه': 4, 'هـ': 4, 'و': 5, 'ز': 6, 'ح': 7,
  '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7,
};

/** «الف» / «هـ» / «A» / «۱» → 0..7؛ نامعتبر → -1 */
export function canonicalOptionIndex(token: string): number {
  const t = norm(token).toLowerCase().replace(/[.\s]/g, '');
  return TOKEN_TO_INDEX[t] ?? -1;
}

/** کلید کاننیک بانک → حرف فارسی برای نمایش (TRUE/FALSE و … دست‌نخورده می‌ماند) */
export function optionLabelFa(label: string): string {
  const i = CANONICAL_OPTION_LETTERS.indexOf(label.trim().toUpperCase() as typeof CANONICAL_OPTION_LETTERS[number]);
  return i >= 0 ? (PERSIAN_OPTION_LETTERS[i] ?? label) : label;
}

/** اندیس صفرمبنا → حرف فارسی گزینه */
export function optionLabelByIndexFa(index: number): string {
  return PERSIAN_OPTION_LETTERS[index] ?? String(index + 1);
}

/** ورودی استاد («الف,ب»، «A,B» یا «1,2») → کلید کاننیک «A,B» */
export function parseAnswerKeyToCanonical(input: string): string {
  return input.split(/[,|،;]+/).map(x => x.trim()).filter(Boolean)
    .map(t => {
      const i = canonicalOptionIndex(t);
      return i >= 0 ? CANONICAL_OPTION_LETTERS[i] : '';
    })
    .filter(Boolean)
    .join(',');
}

/** کلید کاننیک («A,B» یا ['A','B']) → نمایش فارسی «الف,ب» */
export function formatAnswerKeyFa(key: string | readonly string[]): string {
  const parts = Array.isArray(key) ? key : String(key).split(/[,|،;]+/);
  return parts.map(x => optionLabelFa(x.trim())).filter(Boolean).join(',');
}
