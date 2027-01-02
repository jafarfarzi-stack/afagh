// ════════════════════════════════════════════════════════════════════════
//  مدل و منطق خالصِ صفحهٔ انتخاب واحد — تایپ‌ها و helperهای کاتالوگ/سبد
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از EnrollClient؛ بدون هیچ import)
//  در EnrollClient بازصادر (re-export) می‌شوند تا importکننده‌ها دست‌نخورده بمانند.
// ════════════════════════════════════════════════════════════════════════

export type ClassScheduleItem = {
  dayOfWeek: number;
  dayName: string;
  startTime: string;
  endTime: string;
  room?: string;
};

export type ExamScheduleItem = {
  examDate: string;
  startTime: string;
  endTime: string;
};

export type OfferingItem = {
  id: number;
  courseId: number;
  code: string;
  title: string;
  units: number;
  capacity: number;
  enrolled: number;
  group: number;
  professor: string;
  prereq?: string | null;
  /** آیا پیش‌نیاز‌های این درس پاس شده است؟ (false = نیازمند درخواست بایپس) */
  prereqMet?: boolean;
  classSchedules: ClassScheduleItem[];
  examSchedule: ExamScheduleItem | null;
  // توجه: `tuitionFixed` / `tuitionVariable` / `tuitionPerUnit` از این نوع حذف شدند
  // چون هیچ‌جای این صفحه خوانده نمی‌شدند. ساخت آن‌ها در page.tsx است (فایلی که
  // در این تغییر قابل ویرایش نیست)، بنابراین تا اصلاح آن فایل هنوز در payload
  // می‌آیند؛ فقط قرارداد سمت کلاینت دیگر به آن‌ها وابسته نیست.
  tuitionTotal: number;
};

/** درس ترم بالاتر + نتیجهٔ بررسی قواعد همان درس (از سرور) */
export type HigherTermOfferingItem = OfferingItem & {
  recommendedSemester: number;
  classConflict: string | null;
  examConflict: string | null;
  capacityFull: boolean;
  alreadyRequested: boolean;
  checkReasons: string[];
};

/** خلاصهٔ شرایط کلی دانشجو برای «درخواست اخذ از ترم بالاتر» */
export type HigherTermEligibility = {
  eligible: boolean;
  reasons: string[];
  gpa: number | null;
  minGpa: number;
  usedUnits: number;
  capUnits: number;
  remainingUnits: number;
  /** 🎓 دانشجوی ترم آخر — معاف از شرایط معدل/ترم‌های قبل/اخذ کامل ترم جاری */
  graduating: boolean;
  remainingUnitsToGraduate: number;
  currentOrdinal: number | null;
  previousRemainingCount: number;
  ownTermMissingCount: number;
};

export type CartItem = {
  id: number;
  courseId: number;
  code: string;
  title: string;
  units: number;
  group: number;
  /** نام استاد — در عکس فوریِ برگشتی از اکشن‌های سبد پر می‌شود */
  professor?: string;
  classSchedules: ClassScheduleItem[];
  examSchedule: ExamScheduleItem | null;
};

/** درسی که در همین نیمسال به‌صورت قطعی/انتظار ثبت شده است (نه سبدِ موقت). */
export type EnrolledItem = {
  enrollmentId: number;
  status: string;
  code: string;
  title: string;
  units: number;
  group: number;
  professor: string | null;
};

export const ENROLLED_STATUS_LABEL: Record<string, string> = {
  REGISTERED: 'ثبت‌شده',
  FINALIZED: 'نهایی',
  WAITLISTED: 'لیست انتظار',
  PENDING_COUNCIL: 'در انتظار شورا',
};

export type Live = Record<number, { cap: number; enrolled: number; remaining: number }>;

// تبدیل اعداد به فارسی جهت جلوگیری از به‌هم‌ریختگی و ادغام در متن راست‌به‌چپ (Bidi)
export const faNum = (n: any) => (n === null || n === undefined) ? '—' : String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export function checkTimeOverlap(s1: string, e1: string, s2: string, e2: string) {
  return s1.slice(0, 5) < e2.slice(0, 5) && s2.slice(0, 5) < e1.slice(0, 5);
}

/**
 * نرمال‌سازی جست‌وجوی فارسی/عربی — هم‌رفتار با `normalizeFa`/`toEnDigits` در
 * `src/lib/persian-search.ts` (ي→ی · ك→ک · ة→ه · ؤ→و · ئ→ی · أ/إ/آ→ا + حذف
 * اعراب و نیم‌فاصله + ارقام فارسی/عربی → انگلیسی). به‌صورت محلی نوشته شده تا
 * ماژول سروریِ persian-search (که drizzle-orm را import می‌کند) وارد باندل
 * کلاینت نشود.
 */
export function normalizeSearchText(input: string | null | undefined): string {
  return String(input ?? '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ی')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/ـ/g, '')
    .replace(/[\u200B-\u200F\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** آیا این ارائهٔ کاتالوگ با دروس سبد (غیر از گروه‌های هم‌درس) تداخل زمانی دارد؟ */
export function offeringBlocksCart(offering: OfferingItem, cart: CartItem[]): boolean {
  for (const c of cart) {
    // گروه‌های هم‌درس جایگزین یکدیگرند؛ «تغییر گروه» نباید در فیلتر ناپدید شود
    if (c.courseId === offering.courseId) continue;
    for (const cs of offering.classSchedules) {
      for (const cc of c.classSchedules) {
        if (cs.dayOfWeek === cc.dayOfWeek && checkTimeOverlap(cs.startTime, cs.endTime, cc.startTime, cc.endTime)) return true;
      }
    }
    if (
      offering.examSchedule && c.examSchedule &&
      offering.examSchedule.examDate === c.examSchedule.examDate &&
      checkTimeOverlap(offering.examSchedule.startTime, offering.examSchedule.endTime, c.examSchedule.startTime, c.examSchedule.endTime)
    ) return true;
  }
  return false;
}
