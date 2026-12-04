/**
 * تطبیق نرخ پایهٔ حق‌التدریس — منطق خالص و بدون وابستگی دیتابیس.
 *
 * چرا این ماژول جدا است؟
 *  داده‌های «مرتبه» و «مدرک» استادان در سامانه‌های مختلف با نگارش‌های متفاوت
 *  ثبت شده‌اند: «دکتری تخصصی» در پروندهٔ استاد در برابر «دکتری تخصصی (Ph.D.)»
 *  در جدول نرخ مصوب، یا «استاديار» با ی عربی در برابر «استادیار» با ی فارسی.
 *  تطبیق دقیقِ رشته‌ای باعث می‌شد این اساتید «نرخ صفر» بگیرند و مبلغ حق‌التدریس
 *  آن‌ها در فیش، صفر شود. اینجا تطبیق سه‌مرحله‌ای می‌کنیم:
 *
 *    ۱) تطبیق دقیق (همان نگارش جدول)            ← اولویت اول
 *    ۲) تطبیق نرمال‌شده (ی/ک عربی، حذف (Ph.D.)) ← پوشش اکثر ناسازگاری‌ها
 *    ۳) fallback مرتبه (مدرک‌های قدیمی/ناسازگار) ← آخرین راه
 */

/**
 * نرمال‌سازی کلید نرخ (مرتبه یا مدرک):
 * ی/ک عربی → فارسی، حذف نیم‌فاصله و نیم‌فاصله‌های نامرئی، حذف نشانه‌گذاری
 * لاتین مثل (Ph.D.)، و یکسان‌سازی «دکتری تخصصی» به «دکتری».
 */
export function normalizeRateKey(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ی')
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff-]/g, '')
    .toLowerCase()
    .replace(/ph\s*\.?\s*d\s*\.?/g, '')
    .replace(/[()[\].,\-_/\\]/g, '')
    .replace(/\s+/g, '')
    .replace(/دکتریتخصصی/g, 'دکتری')
    .replace(/دکتریتخصص/g, 'دکتری')
    .trim();
}

/** حداقل شکل یک سطر جدول نرخ مصوب (`teaching_rates`) */
export type TeachingRateLike = {
  id: number;
  academicRank: string | null;
  degree: string | null;
  academicBase: string | null;
  effectiveYear: number | null;
  baseRatePerUnit: unknown;
};

export type RateMatchContext = {
  /** مرتبهٔ استاد (پس از اعمال اسنپ‌شاتِ قرارداد) */
  rank: string | null;
  /** مدرک استاد */
  degree: string | null;
  /** پایهٔ استاد (پایهٔ ۱ …) */
  base: string | null;
  /** سال مالی جاری — نرخ‌های با سال مؤثر بزرگ‌تر، در این سال معتبر نیستند */
  fiscalYear: number;
};

/**
 * انتخاب نرخ پایهٔ هر واحد برای یک استاد.
 * مرحلهٔ اول تطبیق دقیق است تا رفتار قدیمی حفظ شود؛ اگر نرسید، نرمال‌شده و
 * در آخر fallbackِ مرتبه امتحان می‌شود تا استاد بدون نرخ باقی نماند.
 */
export function pickTeachingRate<T extends TeachingRateLike>(
  rows: readonly T[],
  ctx: RateMatchContext,
): T | null {
  const nRank = normalizeRateKey(ctx.rank);
  if (!nRank) return null;

  const eligible = rows.filter(r => Number(r.effectiveYear ?? 0) <= ctx.fiscalYear);
  if (!eligible.length) return null;

  // سطرِ پایه‌دار اختصاصی‌تر است و سطرِ تازه‌تر برنده می‌شود.
  const byBase = (a: T, b: T) =>
    ((b.academicBase != null ? 1 : 0) - (a.academicBase != null ? 1 : 0)) ||
    Number(b.effectiveYear ?? 0) - Number(a.effectiveYear ?? 0) ||
    a.id - b.id;

  const baseOk = (r: T) => r.academicBase == null || (ctx.base != null && r.academicBase === ctx.base);

  // ۱) تطبیق دقیق
  if (ctx.rank && ctx.degree) {
    const exact = eligible
      .filter(r => r.academicRank === ctx.rank && r.degree === ctx.degree && baseOk(r))
      .sort(byBase);
    if (exact[0]) return exact[0];
  }

  // ۲) تطبیق نرمال‌شده
  const nDegree = normalizeRateKey(ctx.degree);
  if (nDegree) {
    const normalized = eligible
      .filter(r => normalizeRateKey(r.academicRank) === nRank && normalizeRateKey(r.degree) === nDegree && baseOk(r))
      .sort(byBase);
    if (normalized[0]) return normalized[0];
  }

  // ۳) fallback مرتبه — برای پرونده‌هایی که مدرکشان قدیمی/ناسازگار است
  //    (مثلاً «تربیت بدنی» یا «ریاضی» در ستون مدرکِ قدیمی).
  const rankOnly = eligible
    .filter(r => r.academicBase == null && normalizeRateKey(r.academicRank) === nRank)
    .sort((a, b) => Number(b.effectiveYear ?? 0) - Number(a.effectiveYear ?? 0) || a.id - b.id);
  return rankOnly[0] ?? null;
}
