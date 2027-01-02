// ════════════════════════════════════════════════════════════════════════
//  موتور جداسازی وظایف (Separation of Duties — اقدام ۱ موج ۲)
//
//  چرا وجود دارد:
//    ممیزی عمیق افاق نشان داد «تأییدکننده می‌تواند همان ارجاع‌دهنده باشد»:
//    در چرخهٔ حیات برنامهٔ درسی، همان کاربری که نسخه را به تأیید ارجاع داده
//    (DRAFT_SUBMIT) می‌تواند خودش آن را تأیید (HEAD_APPROVE) و حتی منتشر کند.
//    این فایل قواعد تعارض منافع را **ناب** (بدون DB) نگه می‌دارد تا قابل
//    تست واحد باشد؛ اکشن‌های سرور maker را از جدول رویدادها می‌خوانند و با
//    assertNotSelfApproval قفل می‌کنند.
//
//  سیاست ناکامی:
//    وقتی maker شناخته نیست (دادهٔ قدیمیِ پیش از این گارد، یا نسخه‌ای که
//    مستقیماً در وضعیت REVIEW ساخته شده)، چک **باز** می‌گذارد (fail-open) و
//    هشدار می‌دهد — تا دادهٔ موجود آجری نشود. اما هرجا maker معلوم باشد،
//    تعارض قطعی و fail-closed است.
// ════════════════════════════════════════════════════════════════════════

/** خطای تعارض منافع — کد پایدار برای تشخیص در اکشن‌ها/تست‌ها */
export class SodViolationError extends Error {
  readonly code = 'SOD_SELF_APPROVAL' as const;
  constructor(message: string) {
    super(message);
    this.name = 'SodViolationError';
  }
}

/** کاتالوگ وظایف — هر وظیفه یک «نقشِ در گردش‌کار» است، نه نقش RBAC */
export const SOD_DUTIES = {
  /**maker: ارجاع نسخهٔ برنامهٔ درسی به تأیید (DRAFT_SUBMIT) */
  CURRICULUM_SUBMIT: 'CURRICULUM_SUBMIT',
  /** checker: تأیید مدیرگروهی نسخه (HEAD_APPROVE) */
  CURRICULUM_APPROVE: 'CURRICULUM_APPROVE',
  /** checker: انتشار نهایی نسخه (PUBLISH) — دروازهٔ نهایی */
  CURRICULUM_PUBLISH: 'CURRICULUM_PUBLISH',
} as const;

export type SodDuty = (typeof SOD_DUTIES)[keyof typeof SOD_DUTIES];

export const SOD_DUTY_LABELS: Record<SodDuty, string> = {
  [SOD_DUTIES.CURRICULUM_SUBMIT]: 'ارجاع به تأیید',
  [SOD_DUTIES.CURRICULUM_APPROVE]: 'تأیید مدیرگروهی',
  [SOD_DUTIES.CURRICULUM_PUBLISH]: 'انتشار نهایی',
};

/**
 * ماتریس تعارض: زوج‌های وظایفی که نباید برای **یک موضوع** توسط یک نفر
 * اجرا شوند. جهت مهم است: [maker, checker] یعنی اجراکنندهٔ duty[0]
 * نمی‌تواند همان موضوع را با duty[1] نهایی کند.
 */
export const SOD_CONFLICT_PAIRS: ReadonlyArray<readonly [SodDuty, SodDuty]> = [
  [SOD_DUTIES.CURRICULUM_SUBMIT, SOD_DUTIES.CURRICULUM_APPROVE],
  [SOD_DUTIES.CURRICULUM_APPROVE, SOD_DUTIES.CURRICULUM_PUBLISH],
];

/** آیا این دو وظیفه برای یک موضوع تعارض دارند؟ */
export function hasSodConflict(makerDuty: SodDuty, checkerDuty: SodDuty): boolean {
  return SOD_CONFLICT_PAIRS.some(
    ([a, b]) => (a === makerDuty && b === checkerDuty) || (a === checkerDuty && b === makerDuty),
  );
}

export interface AssertNotSelfApprovalInput {
  /** وظیفهٔ سازنده (مثلاً ارجاع‌دهنده) */
  makerDuty: SodDuty;
  /** وظیفهٔ بررسی‌کننده (مثلاً تأییدکننده/منتشرکننده) */
  checkerDuty: SodDuty;
  /** شناسهٔ کاربری سازنده — اگر نامعلوم باشد (دادهٔ قدیمی) چک باز می‌گذرد */
  makerUserId: number | null | undefined;
  /** شناسهٔ کاربری بررسی‌کننده (کاربر فعلی) */
  checkerUserId: number;
  /** توصیف موضوع برای پیام خطا (مثلاً «نسخهٔ برنامهٔ درسی #۱۲») */
  subject: string;
}

/**
 * قفل اصلی maker≠checker:
 *  - maker نامعلوم → fail-open با هشدار در کنسول (سیاست بالا).
 *  - maker === checker → SodViolationError با پیام فارسی.
 *  - زوج وظایف در ماتریس تعارض نباشد → خطای برنامه‌نویسی (استفادهٔ غلط).
 */
export function assertNotSelfApproval(input: AssertNotSelfApprovalInput): void {
  const { makerDuty, checkerDuty, makerUserId, checkerUserId, subject } = input;

  if (!hasSodConflict(makerDuty, checkerDuty)) {
    throw new Error(
      `پیکربندی SOD نامعتبر است: زوج وظایف ${makerDuty}→${checkerDuty} در ماتریس تعارض ثبت نشده است.`,
    );
  }

  if (makerUserId == null) {
    console.warn(
      `[SOD] maker برای «${subject}» نامعلوم است (${makerDuty} یافت نشد)؛ چک تعارض باز گذاشته شد (fail-open برای دادهٔ قدیمی).`,
    );
    return;
  }

  if (makerUserId === checkerUserId) {
    throw new SodViolationError(
      `تعارض منافع: «${SOD_DUTY_LABELS[checkerDuty]}» برای ${subject} توسط همان کاربری که آن را ` +
      `«${SOD_DUTY_LABELS[makerDuty]}» کرده است مجاز نیست. این موضوع باید توسط شخص دیگری بررسی و نهایی شود.`,
    );
  }
}
