import type { ReactNode } from 'react';
import { toJalaliDisplay } from '@/lib/shamsi';
import { faDigits } from '@/lib/calendar';
import { PAY_TYPE_LABELS, type DiscountBreakdownItem } from '@/lib/finance-rules/statement';
import { fa, balanceBadge, TermTitle } from './transcript-shared';
import { TotalsBlock, TermSummary, TermCompactTable, FullDiscountSection } from './TranscriptCompactSections';
export { TermCompactTable, FullDiscountSection };
import { courseTypeLabelOf } from '@/lib/mali-types';
import { courseTypeFa } from '@/lib/student-labels';

/**
 * ══════════════════════════════════════════════════════════════════════
 *  کارنامهٔ مالی رسمی — سند یکپارچهٔ حرفه‌ای به سبک کارنامهٔ تحصیلی
 *
 *  عمداً هیچ وابستگی سروری (server-only / db / auth) ندارد تا هم در
 *  صفحات سروری (ادمین و دانشجو) و هم در کامپوننت کلاینتی صورت‌حساب
 *  (reports/student-statement) قابل استفاده باشد. تنها ورودی، دادهٔ
 *  آمادهٔ موتور کانونی مالی (getStudentFinance / API صورت‌حساب) است.
 *
 *  قرارداد علامت (یکپارچه با موتور): مثبت = بدهی دانشجو.
 * ══════════════════════════════════════════════════════════════════════
 */


/**
 * سالِ شمسی (۱۴۰۳، ۱۴۰۵…) — «شناسه» است نه «کمیت»؛ نباید جداکنندهٔ هزارگان بگیرد.
 * `toLocaleString` سال ۱۴۰۳ را «۱٬۴۰۳» می‌نویسد که در سربرگ کارنامه غلط است.
 */
const faYear = (n: number | null | undefined): string =>
  n ? String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]) : '—';

/**
 * برچسبِ «نوع درس» برای ستون کارنامه (جایگزینِ «نرخ واحد» — درخواست کاربر):
 * نرخ هر واحد در سما از «نوع درس مالی» می‌آید، نه از واحد؛ پس همان چیزی که
 * واقعاً مبلغ را می‌سازد نمایش داده می‌شود. منطقش در `mali-types` است تا
 * جداگانه تست شود.
 */
const courseTypeLabel = (c: TranscriptCourseView) => courseTypeLabelOf(c);

/**
 * «نوع درس آموزشی» سند قدیمی: ماهیت درس (courses.courseNature) بههمراه کد
 * نوع سما. اگر ماهیت ثبت نشده باشد، از تفکیک واحد نظری/عملی استنتاج میشود؛
 * هیچ برچسبِ ساختگی ساخته نمیشود و در نبود همهٔ داده‌ها «—» چاپ میشود.
 */
const educationalTypeLabel = (c: TranscriptCourseView): string => {
  const theory = Number(c.theoreticalUnits ?? 0);
  const practical = Number(c.practicalUnits ?? 0);
  const nature = String(c.courseNature ?? '').trim()
    || (theory > 0 && practical > 0 ? 'نظری-عملی' : practical > 0 ? 'عملی' : theory > 0 ? 'نظری' : '');
  const code = c.maliType != null ? ` ${fa(c.maliType)}` : '';
  return nature ? `${nature}${code}` : (code.trim() || '—');
};

/**
 * «نوع انتخاب شهریه» — همان `TuitionTypeId` کارنامهٔ سما (روزانه/شبانه/
 * غیرانتفاعی/آموزش عالی آزاد/…) که در `students.tuitionType` مهاجرت شده است.
 *
 * ⚠ پیش‌تر این ستون از `tuition_coefficients.variableCoefficient` خوانده
 * می‌شد؛ آن جدول در تولید **هیچ ردیفی** ندارد، پس ستون همیشه «—» بود
 * (شکایتِ «در سیستم قدیمی پر است، در سیستم ما خط تیره»). ضریب فقط
 * جایگزینِ ثانویه است.
 */
const tuitionSelectionLabel = (c: TranscriptCourseView, studentType?: string | null): string => {
  const label = courseTypeFa(studentType);
  if (label !== '—') return label;
  return c.tuitionCoefficient != null && Number(c.tuitionCoefficient) > 0
    ? `ضریب ${fa(c.tuitionCoefficient)} نیمسال ورود`
    : '—';
};

/** کد‌های سربرگ ترم: عدد از دیتابیس، ارقام فارسی، تهی = «—» (هیچ کُدی سختکد نیست). */
const priceCode = (v: string | number | null | undefined): string => {
  const s = String(v ?? '').trim();
  return s ? faDigits(s) : '—';
};

/**
 * تاریخ شمسی خوانا؛ تهی → خط تیره.
 *
 * ⚠ تاریخ‌هایی که از سما آمده‌اند (مثل `students.entryDate`) **از قبل شمسی**
 * هستند («1400-07-01»)؛ `new Date` آن‌ها را سالِ میلادی ۱۴۰۰ می‌فهمد و تبدیلِ
 * دوباره سالِ سه‌رقمیِ بی‌معنا (۷۷۹) می‌سازد. پس ورودی شمسیِ رشته‌ای
 * دست‌نخورده (فقط با ارقام فارسی) برمی‌گردد.
 */
function jdate(d: string | Date | null | undefined): string {
  // گارد شمسی: برچسب ذخیرهشده («1405-10-22») را سالِ میلادی تفسیر نکن.
  return toJalaliDisplay(d);
}

export interface TranscriptEventView {
  kind: string;
  label: string;
  amount: number;
  dateMs: number | null;
  sign: 1 | -1;
  /** نوع واریز (نقدی، چک، کارت‌خوان سامان، …) — فقط رویداد‌های پرداخت */
  depositType?: string | null;
  /** تاریخِ نمایش، تاریخ واقعی واریز است نه زمان ثبت رکورد */
  datedByDeposit?: boolean;
  // ── مستندسازت پرداختِ مهاجرت‌یافته از سیستم قدیمی (سما، مهاجرت ۰۱۲۱) ──
  payerName?: string | null;
  payerNationalCode?: string | null;
  receiptNo?: string | null;
  voucherNo?: string | null;
  payTypeCode?: number | null;
  accountNo?: string | null;
  cardNo?: string | null;
  bankName?: string | null;
  branchName?: string | null;
  recorderCode?: number | null;
  recorderName?: string | null;
  legacyRem?: string | null;
}

export interface TranscriptCourseView {
  courseCode: string | null;
  courseTitle: string | null;
  units: number;
  perUnit: number;
  amount: number;
  /** نمرهٔ نهایی درس (اگر نهایی شده باشد) */
  grade?: number | null;
  /** ماهیت درس (نظری/عملی/…) */
  courseNature?: string | null;
  /** نوع درس مالی سما (LT7.Mali_type) — همان کدی که نرخ هر واحد را تعیین می‌کند */
  maliType?: number | null;
  /** سطلِ نوع درس در موتور یکپارچه (نظری/عملی/عمومی) — پشتیبانِ maliType */
  offeringType?: string | null;
  theoreticalUnits?: number;
  practicalUnits?: number;
  // ── ستونهای کارنامهٔ مالی «نوع الف» (سند قدیمی سما) ──
  /** «نوع انتخاب درس» (انتخاب واحد / درس انتقالی / درس مستقل / …) */
  selectionType?: string | null;
  /** «وضع» = کد وضعیت نمرهٔ سما (enrollments.samaGradeStatusCode) */
  gradeStatusCode?: string | null;
  /** ضریب شهریهٔ نیمسال (tuition_coefficients) — مبنای «نوع انتخاب شهریه» */
  tuitionCoefficient?: number | null;
}

export interface TranscriptTermView {
  termId: number;
  termTitle: string;
  /** کد ۵ رقمی ترم؛ اگر باشد عنوان کامل «نیمسال اول سال تحصیلی ...» ساخته می‌شود */
  termCode?: string | null;
  /** وضعیت نیمسال دانشجو (در حال تحصیل / مرخصی / مهمان / انصراف / …) — نمایش در سرآیند ترم */
  statusTitle?: string | null;
  charges: number;
  /**
   * تفکیکِ شهریهٔ ترم به «ثابت» و «متغیر» (از نوعِ تراکنش دفتر مالی).
   * سما همین دو قلم را جدا نشان می‌دهد؛ نبودشان در کارنامه یعنی کارشناس مالی
   * نمی‌تواند بفهمد عددِ شهریه از کجا آمده. اگر ترمی این تفکیک را نداشته باشد
   * (دادهٔ قدیمی)، ردیفش چاپ نمی‌شود.
   */
  tuitionFixed?: number;
  tuitionVariable?: number;
  discounts: number;
  /**
   * تفکیکِ تخفیف به قلم‌های مستقل («تخفیف بیتس (سما)»، «تخفیف شهریهٔ ثابت
   * (سما)»، …). جمعش دقیقاً برابرِ `discounts` است؛ تفکیک فقط منشأ عدد را
   * نشان می‌دهد و مانده را تغییر نمی‌دهد.
   */
  discountBreakdown?: DiscountBreakdownItem[];
  sponsorships: number;
  /** بخشی از پوشش که از واریزِ واقعیِ بنیاد/سازمان دولتی آمده است */
  sponsorshipsFromDeposits?: number;
  /** پوششِ صندوق خیریه — با برچسب مستقل «پوشش خیرین» چاپ می‌شود */
  charityCoverage?: number;
  netPayable: number;
  payments: number;
  chequesCleared: number;
  chequesPending: number;
  chequesBounced: number;
  loans: number;
  balance: number;
  events: TranscriptEventView[];
  /** ریز شهریهٔ متغیر دروس ترم (محاسباتی/اطلاعاتی) */
  courses?: TranscriptCourseView[];
  /**
   * منبعِ «وزن» ریز دروس:
   *   ▸ TARIFF = تعرفهٔ رسمی تفصیلی همان سال (نظری×نرخ + عملی×نرخِ نوع درس مالی)
   *   ▸ LEDGER = موتور یکپارچهٔ شهریه (نیمسال‌هایی که تعرفهٔ تفصیلی ندارند)
   * مبلغ هر درس در هر دو حالت به تناسب وزن از جمع «شهریهٔ متغیر» دفتر کل تخصیص
   * می‌یابد (جمع دفتر کل، سند معتبر است).
   */
  coursesBasis?: 'TARIFF' | 'LEDGER';
  /** «کد گروه تعرفه» (uPriceCode) — همان گروهی که نرخ نوع درس مالی از آن آمد */
  tariffGroupCode?: string | null;
  // ── چهار کد سربرگ ترم نوع الف: «کد ثابت · اولیه · کد متغیر · اولیه» ──
  /** کد ثابت (FPrice_code) — ثابت در تمام ترم‌ها، از قالب نیمسال ورود */
  fixedPriceCode?: string | null;
  /** اولیهٔ کد ثابت */
  initialFixedPriceCode?: string | null;
  /** کد متغیر (UPrice_code) مربوط به **همان** نیمسال — سالبهسال تغییر میکند */
  variablePriceCode?: string | null;
  /** اولیهٔ کد متغیر = کد متغیر سال ورود */
  initialVariablePriceCode?: string | null;
}

export interface TranscriptTotalsView {
  charges: number;
  discounts: number;
  /** تفکیکِ تخفیفِ کل دوره — جمعِ تفکیکِ تک‌تکِ ترم‌ها */
  discountBreakdown?: DiscountBreakdownItem[];
  sponsorships: number;
  sponsorshipsFromDeposits?: number;
  charityCoverage?: number;
  payments: number;
  chequesCleared: number;
  chequesPending: number;
  chequesBounced: number;
  loans: number;
  balance: number;
}

export interface TranscriptStudentView {
  fullName: string | null;
  studentCode: string | null;
  /** شمارهٔ پروندهٔ سما (students.parvandehNo) — منبع «شماره پرونده» سربرگ */
  parvandehNo?: string | null;
  nationalCode?: string | null;
  majorTitle?: string | null;
  degreeTitle?: string | null;
  /** کد رشته (majors.majorCode) و کد مقطع (degree_level_configs.code) — جلوی عنوانشان چاپ میشود */
  majorCode?: string | null;
  degreeCode?: string | null;
  entryYear?: number | null;
  /** نیمسال ورود: ۱=مهر، ۲=بهمن، ۳=تابستان (students.entryTerm) */
  entryTerm?: number | null;
  status?: string | null;
  // ── فیلد‌های سربرگ (انعکاس سیستم قدیمی) ──
  facultyTitle?: string | null;
  quotaType?: string | null;
  courseType?: string | null;
  admissionMethod?: string | null;
  entryDate?: string | Date | null;
  settlementDate?: string | Date | null;
  // ── سربرگِ رسمی (عکس و شناسنامه‌ای) ──
  /** مسیر عکس دانشجو (‎/api/photo/{userId}‎) — خالی = کادر «عکس» */
  photoUrl?: string | null;
  /** شمارهٔ شناسنامه (users.birthCertNo) */
  birthCertNo?: string | null;
  /** تاریخ تولد (users.birthDate) */
  birthDate?: string | Date | null;
  /** شمارهٔ سند/نامهٔ صدور — در ستون چپ سربرگ */
  documentNo?: string | null;
  /** نام دانشگاه مبدأ (دانشجوی انتقالی) */
  originUniversityTitle?: string | null;
}

export interface TranscriptChequeView {
  id: number;
  chequeNo?: string | null;
  bankName?: string | null;
  amount: number | string | null;
  dueDate?: string | Date | null;
  status?: string | null;
}

export interface TranscriptLoanView {
  id: number;
  productTitle?: string | null;
  lender?: string | null;
  amount: number | string | null;
  installments?: number | null;
  status?: string | null;
}

const EVENT_LABEL: Record<string, string> = {
  CHARGE: 'بدهی',
  DISCOUNT: 'تخفیف',
  SPONSOR: 'پوشش بنیاد',
  CHARITY: 'پوشش خیرین',
  PAYMENT: 'پرداخت',
  CHEQUE: 'چک',
  LOAN: 'مساعده',
  CLEARANCE: 'تسویه',
};

/** نیمسال ورود (students.entryTerm): ۱=مهر، ۲=بهمن، ۳=تابستان */
const TERM_FA: Record<number, string> = { 1: 'مهرماه', 2: 'بهمن‌ماه', 3: 'تابستان' };


const STATUS_FA: Record<string, string> = {  ACTIVE: 'فعال',
  INACTIVE: 'غیرفعال',
  GRADUATED: 'دانش‌آموخته',
  WITHDRAWN: 'انصرافی',
  EXPELLED: 'اخراجی',
  SUSPENDED: 'معلق',
};

/** نگاشت کد سهمیه (students.quotaType) به برچسب فارسی — ناشناخته = مقدار خام */
const QUOTA_FA: Record<string, string> = {
  NORMAL: 'منطقه‌ای (آزاد)',
  REGION1: 'منطقه ۱',
  REGION2: 'منطقه ۲',
  REGION3: 'منطقه ۳',
  SHAHRIYE: 'شهریه‌پرداز',
  MARTYR: 'خانوادهٔ شهید',
  MEMORIAL: 'ایثارگران',
  RURAL: 'روستایی',
};
const quotaLabel = (q: string | null | undefined) => (q ? (QUOTA_FA[q] ?? q) : '—');


function toNum(v: number | string | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** نمایش ۴ رقم آخر (برای ماسک‌کردن شماره حساب در نمای دانشجو) */
function last4(s: string | null | undefined): string {
  if (!s) return '';
  return s.length > 4 ? '••••' + s.slice(-4) : s;
}
/** ماسک‌کردن کد ملی: در نمای کارشناس مالی کامل، در نمای دانشجو ۴ رقم آخر */
function maskNC(nc: string | null | undefined, isFinance: boolean): string {
  if (!nc) return '';
  if (isFinance) return nc;
  return nc.length > 4 ? '••••' + nc.slice(-4) : nc;
}

/**
 * یک قلمِ فرادادهٔ پرداخت — «برچسب: مقدار» در یک تکهٔ جدا‌نشدنی.
 *
 * چرا کامپوننت و نه span تکراری؟ چون این اقلام ۷ تا ۸ عددند و اگر هر کدام
 * `block` باشند، هر پرداخت ۸ سطر کاغذ می‌خورد و کارنامه پخش‌وپلا می‌شود.
 * با `whitespace-nowrap` هر قلم سالم می‌ماند و شکستن فقط بینِ اقلام رخ می‌دهد.
 */
function Meta({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap" title={`${k}: ${v}`}>
      <span className="text-slate-400">{k}:</span>
      <b className={`font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} dir={mono ? 'ltr' : undefined}>{v}</b>
    </span>
  );
}

export interface FinancialTranscriptProps {
  student: TranscriptStudentView;
  terms: TranscriptTermView[];
  totals: TranscriptTotalsView;
  /** عنوان دانشگاه در سربرگ — از رکورد دانشگاه یا تنظیمات سراسری (UNIVERSITY_NAME) */
  universityTitle?: string | null;
  /** آرم/نشان اختصاصی دانشگاه در مدخل میانی سربرگ؛ خالی = نشان دایره‌ای پیش‌فرض */
  logoUrl?: string | null;
  /** تاریخ صدور شمسی در سربرگ (اگر داده نشود، چاپ نمی‌شود — برای جلوگیری از ناهماهنگی hydration در کلاینت) */
  issuedAt?: string | null;
  /** عنوان بخش جمع (پیش‌فرض: «جمع کل دوره») */
  scopeLabel?: string;
  /** رویداد‌های هر ترم نمایش داده شوند؟ (پیش‌فرض: بله) */
  showEvents?: boolean;
  /** نقش بیننده: دانشجو فقط ماسک‌شده می‌بیند؛ کارشناس مالی/ادمین مستندات کامل (شماره حساب/کارت) را می‌بیند */
  viewerRole?: 'STUDENT' | 'FINANCE' | 'ADMIN';
  /** نسخهٔ رسمی تأییدشده (درخواست FINANCE_STATEMENT تأیید شده) — نوار «غیرقابل استناد» حذف و QR فعال می‌شود */
  official?: boolean;
  /** جدول چک‌ها / وام‌ها (اگر خالی باشند، بخششان چاپ نمی‌شود) */
  cheques?: TranscriptChequeView[];
  loans?: TranscriptLoanView[];
  /** بلوک الحاقی بعد از مشخصات (مثلاً جعبهٔ ضریب شهریه در نمای ادمین) */
  leadBlock?: ReactNode;
  /** بلوک رسمیت انتهای سند (مثلاً QR استعلام + مهر در نمای دانشجو) */
  verifyBlock?: ReactNode;
  /** صادرکنندهٔ نسخه: نام کارشناس چاپ‌کننده (فوتر «چاپ/صدور توسط …») */
  issuerName?: string;
  issuerRole?: string;
}

export default function FinancialTranscript({
  student,
  terms,
  totals,
  universityTitle,
  logoUrl,
  issuedAt,
  scopeLabel,
  showEvents = true,
  viewerRole = 'STUDENT',
  official = false,
  cheques = [],
  loans = [],
  leadBlock,
  verifyBlock,
  issuerName,
  issuerRole,
}: FinancialTranscriptProps) {
  const paidTotal = totals.payments + totals.chequesCleared + totals.loans;
  const grand = balanceBadge(totals.balance);
  const isFinance = viewerRole === 'FINANCE' || viewerRole === 'ADMIN';

  // یک ترم در هر ردیف — جدول ۱۱ستونۀ ریز دروس و سربرگ ۶قلمی ترم در A4
  // عمودی فقط در یک کارت تمامعرض خوانا است (دو کارتِ ~۹۶mm جا نمیشود).
  const chunks: TranscriptTermView[][] = [];
  for (let i = 0; i < terms.length; i += 1) chunks.push(terms.slice(i, i + 1));

  // ماندهٔ قبلی (انتقالی) هر ترم = جمعِ ماندهٔ همهٔ ترم‌های پیش از آن (به ترتیب زمانی)
  const priorByTermId = new Map<number, number>();
  {
    let running = 0;
    for (const t of terms) { priorByTermId.set(t.termId, running); running += t.balance; }
  }

  // جمعِ شهریهٔ ثابت/متغیرِ کل دوره — برای تفکیکِ خانهٔ «جمع شهریه» در جدول بالا
  const sumFixed = terms.reduce((a, t) => a + (t.tuitionFixed ?? 0), 0);
  const sumVariable = terms.reduce((a, t) => a + (t.tuitionVariable ?? 0), 0);
  // جمعِ «خالص» کل دوره — از خودِ ردیف‌های ترم (تعریفِ موتور: netPayable)، مثل نوع ب
  const totalNet = terms.reduce((a, t) => a + t.netPayable, 0);

  return (
    <div dir="rtl" className="transcript-print-area tr-root tr-fin-root bg-white border-2 border-slate-800 shadow-xl print:shadow-none text-xs text-slate-800">
      {/* ساختار سند به سبک کارنامهٔ تحصیلی: table.tr-doc با thead/tfoot تا سربرگ
          و بلوک امضا در همهٔ صفحات چاپ تکرار شوند و ردیف‌ها بین دو صفحه نشکنند. */}
      <table className="tr-doc rt w-full max-w-full border-collapse" style={{ tableLayout: 'fixed' }}>
        <caption className="sr-only">کارنامهٔ مالی دانشجو</caption>
        <thead>
          <tr>
            <td className="tr-doc-cell">
      {/* ── سربرگ سه‌بخشی رسمی دانشگاه (همان مدل کارنامهٔ تحصیلی: right/center/left) ── */}
      <div className="px-4 pt-4 pb-2 border-b-2 border-slate-800">
        <div className="grid grid-cols-1 gap-3 text-center sm:grid-cols-3 sm:items-center sm:gap-0">
          {/* ستون وسط (نشان و عنوان سند) - اول در موبایل */}
          <div className="order-first flex flex-col items-center justify-center sm:order-none">
            {logoUrl ? (
              <img src={logoUrl} alt="آرم دانشگاه" className="mb-1 h-12 w-12 shrink-0 object-contain" />
            ) : (
              <span className="mb-1 rounded border border-dashed border-slate-300 px-1.5 py-1 text-[12px] text-slate-400">ارم دانشگاه</span>
            )}
            <h2 className="border-b border-slate-800 pb-0.5 px-4 text-base font-black tracking-wide text-slate-950">کارنامهٔ مالی دانشجو</h2>
            <p className="mt-0.5 text-3xs text-slate-600">صورت وضعیت بدهی، تخفیف، پوشش، پرداخت، چک و وام — ترم‌به‌ترم</p>
          </div>
          {/* ستون راست */}
          <div className="text-center sm:text-right space-y-1">
            <p className="font-bold text-slate-800">جمهوری اسلامی ایران</p>
            <p className="font-semibold text-slate-700">وزارت علوم، تحقیقات و فناوری</p>
            {universityTitle ? <p className="font-extrabold text-slate-900 text-sm">{universityTitle}</p> : null}
            <p className="text-2xs text-slate-500">معاونت اداری و مالی — ادارهٔ امور مالی</p>
            {issuedAt ? <p className="text-2xs text-slate-600">تاریخ صدور: <b className="font-mono">{issuedAt}</b></p> : null}
          </div>
          {/* ستون چپ — عکس دانشجو (چپ‌چین در انتهای سربرگ؛ همان الگوی کارنامهٔ تحصیلی.
              نسبت ۳×۴ با object-cover قفل شده تا چهره در چاپ کشیده نشود.) */}
          <div className="flex w-[17mm] shrink-0 justify-end">
            <div className="h-[22mm] w-[17mm] shrink-0 overflow-hidden border border-slate-400">
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt="عکس دانشجو"
                  className="h-full w-full object-cover"
                  style={{ objectFit: 'cover', objectPosition: '50% 30%' }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[12px] text-slate-400">عکس</div>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* نوار وضعیت سند — فقط در نمای دانشجو (سندِ کارشناس/ادمین سندِ کاری رسمی است).
          • تأییدنشده: «غیرقابل استناد / در انتظار تأیید»
          • تأییدشده (درخواست FINANCE_STATEMENT در وضعیت APPROVED): نوار سبز رسمیت.
          متن + کادر ضخیم (نه فقط پس‌زمینه) تا در چاپ سیاه‌وسفید هم خوانده شود. */}
      {!isFinance && !official && (
        <div className="tr-unverified-band mx-4 mb-2 mt-1.5 flex flex-wrap items-center justify-between gap-2 border-2 border-amber-700 bg-amber-50 px-2 py-1 text-3xs font-black text-amber-950">
          <span><span aria-hidden="true">⚠️</span> این کارنامه تا تأیید و مهر کارشناس امور مالی <u>غیرقابل استناد</u> است.</span>
          <span className="shrink-0 font-mono text-[12px] text-amber-900">وضعیت: در انتظار تأیید</span>
        </div>
      )}
      {!isFinance && official && (
        <div className="tr-official-band mx-4 mb-2 mt-1.5 flex flex-wrap items-center justify-between gap-2 border-2 border-emerald-700 bg-emerald-50 px-2 py-1 text-3xs font-black text-emerald-950">
          <span><span aria-hidden="true">✅</span> این کارنامه با تأیید کارشناس امور مالی، دارای <u>رمز استعلام اصالت (QR)</u> است.</span>
          <span className="shrink-0 font-mono text-[12px] text-emerald-900">وضعیت: تأییدشده</span>
        </div>
      )}
            </td>
          </tr>
        </thead>
        <tbody>
          <tr className="tr-doc-row">
            <td className="tr-doc-cell">
      <div className="space-y-3 p-4">
        {/* ── مشخصات فشرده (۳ جفت در هر سطر) + عکس در سمت چپ (درخواست کاربر) ── */}
        <div className="flex items-stretch gap-1.5">
          <div className="mc-desktop w-full">
          <table className="tr-fin-info w-full border-collapse border border-slate-700 text-3xs rt">
          <caption className="sr-only">مشخصات فردی و تحصیلی دانشجو</caption>
          <tbody>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">نام و نام خانوادگی</td>
              <td className="border border-slate-300 px-1.5 py-1 font-medium">{student.fullName || '—'}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">کد ملی</td>
              <td className="border border-slate-300 px-1.5 py-1">{faDigits(student.nationalCode || '—')}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">شمارهٔ دانشجویی</td>
              {/* بدون `dir="ltr"` و `font-mono`: این دو باعث می‌شدند این خانه
                  چپ‌چین و با فونتِ متفاوت از بقیهٔ سربرگ دیده شود (درخواست کاربر). */}
              <td className="border border-slate-300 px-1.5 py-1">{faDigits(student.studentCode || '—')}</td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">مقطع</td>
              <td className="border border-slate-300 px-1.5 py-1">
                {student.degreeTitle || '—'}
                {student.degreeCode ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.degreeCode)})</span> : null}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">رشته</td>
              <td className="border border-slate-300 px-1.5 py-1">
                {student.majorTitle || '—'}
                {student.majorCode ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.majorCode)})</span> : null}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">نیمسال ورود</td>
              <td className="border border-slate-300 px-1.5 py-1">
                {student.entryTerm
                  ? `${TERM_FA[student.entryTerm] ?? `نیمسال ${fa(student.entryTerm)}`}${student.entryYear ? ' ' + faYear(student.entryYear) : ''}`
                  : (student.entryYear ? faYear(student.entryYear) : '—')}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">دانشکده</td>
              <td className="border border-slate-300 px-1.5 py-1">{student.facultyTitle || '—'}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">سهمیه</td>
              <td className="border border-slate-300 px-1.5 py-1">
                {quotaLabel(student.quotaType)}
                {/* کدِ خامِ سهمیه کنار عنوان — کارشناس مالی برای تطبیق با سما به آن نیاز دارد */}
                {student.quotaType ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.quotaType)})</span> : null}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">نوع دوره</td>
              <td className="border border-slate-300 px-1.5 py-1">
                {courseTypeFa(student.courseType)}
                {/* کدِ نوع دوره (students.studyingMode) کنار عنوان — مثلِ مقطع و رشته */}
                {student.courseType ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.courseType)})</span> : null}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">تاریخ ورود</td>
              <td className="border border-slate-300 px-1.5 py-1">{jdate(student.entryDate)}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">روش پذیرش</td>
              <td className="border border-slate-300 px-1.5 py-1">{student.admissionMethod || '—'}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">تاریخ تسویه</td>
              <td className="border border-slate-300 px-1.5 py-1">{jdate(student.settlementDate)}</td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">تاریخ تولد</td>
              <td className="border border-slate-300 px-1.5 py-1">{jdate(student.birthDate)}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">شمارهٔ شناسنامه</td>
              <td className="border border-slate-300 px-1.5 py-1">{faDigits(student.birthCertNo || '—')}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">وضعیت مالی</td>
              <td className="border border-slate-300 px-1.5 py-1">
                <span className={`rounded-full border px-2 py-0.5 text-[12px] font-black ${grand.cls}`}>{grand.text}</span>
              </td>
            </tr>
            {/* شناسه‌های سند — قبلاً در ستون چپ سربرگ بود؛ با انتقال عکس به سربرگ
                (الگوی کارنامهٔ تحصیلی) به جدول مشخصات منتقل شد */}
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">شمارهٔ سند</td>
              <td className="border border-slate-300 px-1.5 py-1 font-mono">{student.documentNo || '—'}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">شمارهٔ پرونده</td>
              <td className="border border-slate-300 px-1.5 py-1 font-mono">{faDigits(student.parvandehNo || student.studentCode || '—')}</td>
              <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">وضعیت</td>
              <td className="border border-slate-300 px-1.5 py-1">{(student.status && STATUS_FA[student.status]) || student.status || '—'}</td>
            </tr>
            {student.originUniversityTitle ? (
              <tr>
                <td className="border border-slate-300 bg-slate-100 px-1.5 py-1 font-bold text-slate-700">دانشگاه مبدأ</td>
                <td colSpan={5} className="border border-slate-300 px-1.5 py-1">{student.originUniversityTitle}</td>
              </tr>
            ) : null}
          </tbody>
          </table>
          </div>
          {/* عکس دانشجو به سربرگ منتقل شد (ستون چپ سربرگ — الگوی کارنامهٔ تحصیلی)؛
              اینجا دیگر تصویر تکراری چاپ نمی‌شود. */}
        </div>

        {/* نمای کارتیِ موبایلِ مشخصات — همان اقلامِ جدول بالا با برچسبِ هر فیلد */}
        <div className="mc-list" aria-label="مشخصات فردی و تحصیلی دانشجو">
          <div className="mc-card">
            <div className="mc-card__body">
              <div className="mc-field">
                <span className="mc-field__label">نام و نام خانوادگی</span>
                <span className="mc-field__value font-medium">{student.fullName || '—'}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">کد ملی</span>
                <span className="mc-field__value">{faDigits(student.nationalCode || '—')}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">شمارهٔ دانشجویی</span>
                <span className="mc-field__value">{faDigits(student.studentCode || '—')}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">مقطع</span>
                <span className="mc-field__value">
                  {student.degreeTitle || '—'}
                  {student.degreeCode ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.degreeCode)})</span> : null}
                </span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">رشته</span>
                <span className="mc-field__value">
                  {student.majorTitle || '—'}
                  {student.majorCode ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.majorCode)})</span> : null}
                </span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">نیمسال ورود</span>
                <span className="mc-field__value">
                  {student.entryTerm
                    ? `${TERM_FA[student.entryTerm] ?? `نیمسال ${fa(student.entryTerm)}`}${student.entryYear ? ' ' + faYear(student.entryYear) : ''}`
                    : (student.entryYear ? faYear(student.entryYear) : '—')}
                </span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">دانشکده</span>
                <span className="mc-field__value">{student.facultyTitle || '—'}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">سهمیه</span>
                <span className="mc-field__value">
                  {quotaLabel(student.quotaType)}
                  {student.quotaType ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.quotaType)})</span> : null}
                </span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">نوع دوره</span>
                <span className="mc-field__value">
                  {courseTypeFa(student.courseType)}
                  {student.courseType ? <span className="ms-1 whitespace-nowrap font-mono font-bold text-slate-700" dir="ltr">({priceCode(student.courseType)})</span> : null}
                </span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">تاریخ ورود</span>
                <span className="mc-field__value">{jdate(student.entryDate)}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">روش پذیرش</span>
                <span className="mc-field__value">{student.admissionMethod || '—'}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">تاریخ تسویه</span>
                <span className="mc-field__value">{jdate(student.settlementDate)}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">تاریخ تولد</span>
                <span className="mc-field__value">{jdate(student.birthDate)}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">شمارهٔ شناسنامه</span>
                <span className="mc-field__value">{faDigits(student.birthCertNo || '—')}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">وضعیت مالی</span>
                <span className="mc-field__value">
                  <span className={`rounded-full border px-2 py-0.5 text-[12px] font-black ${grand.cls}`}>{grand.text}</span>
                </span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">شمارهٔ سند</span>
                <span className="mc-field__value font-mono">{student.documentNo || '—'}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">شمارهٔ پرونده</span>
                <span className="mc-field__value font-mono">{faDigits(student.parvandehNo || student.studentCode || '—')}</span>
              </div>
              <div className="mc-field">
                <span className="mc-field__label">وضعیت</span>
                <span className="mc-field__value">{(student.status && STATUS_FA[student.status]) || student.status || '—'}</span>
              </div>
              {student.originUniversityTitle ? (
                <div className="mc-field">
                  <span className="mc-field__label">دانشگاه مبدأ</span>
                  <span className="mc-field__value">{student.originUniversityTitle}</span>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {leadBlock}

        {/* ── عنوان بخش ترم‌ها ── */}
        <h3 className="tr-courses-title border-b-2 border-slate-800 pb-1 text-[12px] font-black text-slate-900">ریز ترم‌به‌ترم</h3>
        {terms.length === 0 ? (
          <p className="rounded-lg border border-slate-300 bg-slate-50 py-6 text-center text-slate-500">هیچ تراکنش مالی برای این دانشجو ثبت نشده است.</p>
        ) : null}
      </div>
            </td>
          </tr>

          {/* ── هر ردیفِ ترم‌ها یک <tr> مستقل است ──
              چرا؟ پیش‌تر **کل** سند در یک `<tr>` جا می‌گرفت. Chrome ردیفِ
              بسیار بلندِ جدول را بین صفحه‌ها نمی‌شکند؛ نتیجه این بود که محتوای
              بعد از صفحهٔ اول بریده می‌شد یا از کادر بیرون می‌زد — همان
              «چاپِ به‌هم‌ریخته»ای که کاربر گزارش کرد. با یک <tr> برای هر
              ترم، شکستنِ صفحه بینِ ردیف‌ها انجام می‌شود و هیچ کارتی نصف نمی‌شود. */}
          {chunks.map((group, gi) => (
            <tr key={`terms-${gi}`} className="tr-doc-row">
              <td className="tr-doc-cell">
                <div className="px-4 pb-2">
                <div className="tr-fin-row break-inside-avoid grid grid-cols-1 gap-2">
                  {group.map((t) => {
                    const b = balanceBadge(t.balance);
                    return (
                      <div key={t.termId} className="term-block break-inside-avoid overflow-hidden rounded-lg border border-slate-700">
                        <div className="flex items-center justify-between gap-1 border-b border-slate-700 bg-slate-100 px-2 py-1.5">
                          <div className="min-w-0">
                            <div className="text-[12px] font-medium text-slate-500">نام نیمسال</div>
                            <h4 className="text-2xs font-black text-slate-900"><TermTitle t={t} /></h4>
                          </div>
                          <span className={`shrink-0 rounded-full border px-1.5 py-px text-[12px] font-black ${b.cls}`}>{b.text}</span>
                        </div>
                        {/* سربرگ ترم: وضع نیمسال + مبنای نرخ + کد گروه تعرفه.
                            «وضع نیمسال» همیشه چاپ میشود (حتی اگر داده نداشته باشد)
                            تا کارشناس مالی بداند فیلد وجود دارد و خالی است. */}
                        {/* سربرگ ترم نوع الف — عیناً شش قلم سند قدیمی سما:
                            نیمسال · وضعیت دانشجو · کد ثابت · اولیه · کد متغیر · اولیه
                            ⚠ کد‌ها همگی از دیتابیس میآیند: ثابت از «قالب نیمسال ورود»،
                            متغیر از tuition_term_tariff همان سال. پیشتر هر سه کد
                            یک tariffGroupCode تکراری بودند؛ اینجا جدا و درستاند. */}
                        <div className="tr-term-meta grid grid-cols-2 gap-x-2 gap-y-0.5 border-b border-slate-200 bg-white px-2 py-1 text-[12px] leading-tight sm:grid-cols-3 lg:grid-cols-6">
                          <div className="min-w-0"><span className="text-slate-500">نیمسال: </span><b className="font-mono font-bold text-slate-800" dir="ltr">{priceCode(t.termCode)}</b></div>
                          <div className="min-w-0"><span className="text-slate-500">وضعیت دانشجو: </span><b className="font-bold text-slate-800">{t.statusTitle || '—'}</b></div>
                          <div className="min-w-0"><span className="text-slate-500">کد ثابت: </span><b className="font-mono font-bold text-slate-800" dir="ltr">{priceCode(t.fixedPriceCode)}</b></div>
                          <div className="min-w-0"><span className="text-slate-500">اولیه: </span><b className="font-mono font-bold text-slate-800" dir="ltr">{priceCode(t.initialFixedPriceCode ?? t.fixedPriceCode)}</b></div>
                          <div className="min-w-0"><span className="text-slate-500">کد متغیر: </span><b className="font-mono font-bold text-slate-800" dir="ltr">{priceCode(t.variablePriceCode ?? t.tariffGroupCode)}</b></div>
                          <div className="min-w-0"><span className="text-slate-500">اولیه: </span><b className="font-mono font-bold text-slate-800" dir="ltr">{priceCode(t.initialVariablePriceCode)}</b></div>
                        </div>
                        {t.courses && t.courses.length > 0 && (
                          <div className="border-t border-slate-200">
                            <p className="bg-slate-50 px-2 py-1 text-[12px] font-black text-slate-700">ریز شهریه متغیر دروس</p>
                            <table className="tr-term-table tr-fin-courses w-full border-collapse text-[12px] rt" style={{ tableLayout: 'fixed' }}>
                              <caption className="sr-only">ریز شهریهٔ متغیر دروس</caption>
                              {/* ۱۱ ستون دقیقِ سند قدیمی سما — بدون «ردیف».
                                  جدول RTL است: اولین <th scope="col"> سمت راست قرار میگیرد،
                                  پس ترتیب زیر همان «راست به چپ» تأییدشدهٔ همکاران مالی است. */}
                              <colgroup>
                                <col style={{ width: '8%' }} />
                                <col style={{ width: '20%' }} />
                                <col style={{ width: '5%' }} />
                                <col style={{ width: '5%' }} />
                                <col style={{ width: '12%' }} />
                                <col style={{ width: '9%' }} />
                                <col style={{ width: '5%' }} />
                                <col style={{ width: '4%' }} />
                                <col style={{ width: '12%' }} />
                                <col style={{ width: '11%' }} />
                                <col style={{ width: '9%' }} />
                              </colgroup>
                              <thead>
                                <tr className="bg-slate-50 text-slate-600">
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">کد درس</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 font-bold">نام درس</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">نظری</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">عملی</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">نوع درس آموزشی</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">نوع انتخاب درس</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">نمره</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">وضع</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">نوع انتخاب شهریه</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">نوع درس مالی</th>
                                  <th scope="col" className="border-t border-slate-200 px-1 py-0.5 text-center font-bold">شهریه</th>
                                </tr>
                              </thead>
                              <tbody>
                                {t.courses.map((c, i) => (
                                  <tr key={i} className="border-t border-slate-100">
                                    <td className="px-1 py-0.5 text-center font-mono" dir="ltr">{c.courseCode ? faDigits(String(c.courseCode)) : '—'}</td>
                                    <td className="tr-course-title px-1 py-0.5 font-medium">{c.courseTitle || '—'}</td>
                                    <td className="px-1 py-0.5 text-center font-mono">{fa(c.theoreticalUnits ?? 0)}</td>
                                    <td className="px-1 py-0.5 text-center font-mono">{fa(c.practicalUnits ?? 0)}</td>
                                    <td className="px-1 py-0.5 text-center">{educationalTypeLabel(c)}</td>
                                    <td className="px-1 py-0.5 text-center">{c.selectionType || '—'}</td>
                                    <td className="px-1 py-0.5 text-center font-mono">{c.grade != null ? fa(c.grade) : '—'}</td>
                                    <td className="px-1 py-0.5 text-center font-mono" dir="ltr">{priceCode(c.gradeStatusCode)}</td>
                                    <td className="px-1 py-0.5 text-center">{tuitionSelectionLabel(c, student.courseType)}</td>
                                    <td className="px-1 py-0.5 text-center">
                                      {courseTypeLabel(c)}
                                      {c.maliType != null ? <span className="tr-mali-code ms-1 font-mono font-bold text-slate-700">({fa(c.maliType)})</span> : null}
                                    </td>
                                    <td className="px-1 py-0.5 text-left font-black">{fa(c.amount)}</td>
                                  </tr>
                                ))}
                                <tr className="border-t border-slate-200 bg-slate-50/60">
                                  <td colSpan={2} className="px-1 py-0.5 font-black">جمع متغیر دروس</td>
                                  <td className="px-1 py-0.5 text-center font-black">{fa(t.courses.reduce((a, c) => a + (Number(c.theoreticalUnits) || 0), 0))}</td>
                                  <td className="px-1 py-0.5 text-center font-black">{fa(t.courses.reduce((a, c) => a + (Number(c.practicalUnits) || 0), 0))}</td>
                                  <td colSpan={6} className="px-1 py-0.5"></td>
                                  <td className="px-1 py-0.5 text-left font-black">{fa(t.courses.reduce((a, c) => a + (Number(c.amount) || 0), 0))}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}
                        {/* ردیف‌های «بدهی» (CHARGE) عمداً حذف شدهاند: همان مبالغ در
                            خلاصهٔ ترم (شهریه / ثابت / متغیر) بالای همین کارت تفکیک شدهاند و
                            چاپِ دوبارهٔ «بدهی: … (سما)» تکرار بود (شکایت کاربر). */}
                        {showEvents && t.events.some((e) => e.kind !== 'CHARGE') && (
                          <ul className="space-y-0.5 border-t border-slate-200 bg-slate-50/60 px-2 py-1.5">
                            {t.events.filter((e) => e.kind !== 'CHARGE').map((e, i) => (
                              <li key={i} className="flex items-start justify-between gap-1 text-[12px]">
                                <span className="min-w-0 flex-1 text-slate-600">
                                  <span className="font-bold text-slate-700">{EVENT_LABEL[e.kind] || e.kind}:</span>{' '}
                                  <span className="break-words">{e.label}</span>
                                  {/* نوع واریز — ستون مستقل، نه تکرارِ داخل پرانتزِ شرح */}
                                  {e.depositType ? (
                                    <span className="mx-1 inline-block whitespace-nowrap rounded border border-sky-300 bg-sky-50 px-1 py-px align-middle text-[12px] font-bold text-sky-800">
                                      {e.depositType}
                                    </span>
                                  ) : null}
                                  {e.dateMs ? (
                                    <span className="text-slate-500">
                                      {' — '}
                                      <span dir="ltr">{jdate(new Date(e.dateMs))}</span>
                                      {e.datedByDeposit ? ' (تاریخ واریز)' : ''}
                                    </span>
                                  ) : null}
                                  {/* ── مستندسازت پرداخت (مهاجرت ۰۱۲۱) ──
                                      همهٔ اقلام در **یک خطِ فشرده** با جداکنندهٔ نقطه
                                      می‌آیند (درخواست کاربر: هر قلم یک سطر نشود و
                                      متن «پخش‌وپلا» دیده نشود). فقط وقتی عرضِ کارت
                                      کم بیاید، خودِ مرورگر به سطر بعد می‌شکند.
                                      در نمای کارشناس مالی/ادمین شماره حساب و کارت
                                      کامل است؛ در نمای دانشجو حساب ماسک و کارت حذف. */}
                                  {/* گیتِ نمایشِ مستندسازت عمداً به `kind` وابسته نیست:
                                      واریزِ بنیاد و وام هم رویدادِ SPONSOR/LOAN
                                      می‌شوند ولی فیش و سند و پرداخت‌کننده دارند و
                                      باید دیده شوند. هر رویدادی که این اقلام را
                                      داشته باشد، نمایش داده می‌شود. */}
                                  {/* ⚠ `e.legacyRem` عمداً در شرطِ نمایش نیست: در نوع الف
                                      «یادداشت اصل» چاپ نمی‌شود، پس نباید باعثِ
                                      رندرِ یک خطِ خالی شود. */}
                                  {(e.receiptNo || e.payerName || e.accountNo || e.cardNo || e.voucherNo || e.payTypeCode != null || e.recorderName) && (
                                    <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0 text-[12px] leading-tight text-slate-500">
                                      {e.receiptNo && <Meta k="فیش" v={faDigits(e.receiptNo)} mono />}
                                      {e.payerName && (
                                        <Meta
                                          k="پرداخت‌کننده"
                                          v={e.payerName + (isFinance && e.payerNationalCode ? ` (${faDigits(maskNC(e.payerNationalCode, isFinance))})` : '')}
                                        />
                                      )}
                                      {e.accountNo && <Meta k="حساب" v={faDigits(isFinance ? e.accountNo : last4(e.accountNo))} mono />}
                                      {isFinance && e.cardNo && <Meta k="کارت" v={faDigits(e.cardNo)} mono />}
                                      {e.payTypeCode != null && <Meta k="نوع" v={String(PAY_TYPE_LABELS[e.payTypeCode] ?? e.payTypeCode)} />}
                                      {e.voucherNo && <Meta k="سند" v={faDigits(e.voucherNo)} mono />}
                                      {isFinance && e.recorderName && <Meta k="ثبت" v={e.recorderName} />}
                                      {/* ⚠ «یادداشت اصل» (legacyRem) در **نوع الف چاپ نمی‌شود**
                                          (درخواست کاربر: بدهی/یادداشتِ واردشده از سیستم قدیم
                                          نباید در سندِ رسمیِ کارتی دیده شود). در **نوع ب**
                                          همچنان نمایش داده می‌شود — آنجا سندِ کارشناسِ
                                          مالی است و ردیابیِ مستندات لازم است. */}
                                    </span>
                                  )}
                                </span>
                                <span className={`shrink-0 font-bold ${e.sign === 1 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                  {e.sign === 1 ? '+' : '−'}{fa(e.amount)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {/* خلاصهٔ ترم — پایین کارت (نه بالا)، سه قلم در هر سطر تا فشرده شود.
                            خودِ جدول کادرِ کامل دارد (مثل جدولِ ریز)، پس پوششِ بیرونی
                            کادر/پس‌زمینه نمی‌گیرد تا خطِ دوتایی چاپ نشود. */}
                        <div className="pt-1">
                          <TermSummary t={t} priorBalance={priorByTermId.get(t.termId) ?? 0} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                </div>
              </td>
            </tr>
          ))}

          {/* ── ردیف «مجموع»: جدولِ فشردهٔ ریزِ ترم‌ها + جمعِ زیرِ هر ستون ──
              درخواست کاربر: «مجموع زیر هر ستون نیست چرا؟» — جدول فشردهٔ ترم‌به‌ترم
              با ردیفِ «مجموع (کل)» زیرِ هر ستون اینجا میآید؛ همهٔ اعداد از همان
              پراپ‌های موتور کانونی (terms/totals) میآیند، محاسبهٔ تازهای نیست. */}
          {terms.length > 0 && (
            <tr className="tr-doc-row">
              <td className="tr-doc-cell">
                <div className="px-4 pb-2">
                  <TermCompactTable
                    terms={terms}
                    totals={totals}
                    paidTotal={paidTotal}
                    sumFixed={sumFixed}
                    footerExtra={
                      <TotalsBlock
                        totals={totals}
                        sumFixed={sumFixed}
                        sumVariable={sumVariable}
                        paidTotal={paidTotal}
                        scopeLabel={scopeLabel}
                      />
                    }
                    sumVariable={sumVariable}
                    totalNet={totalNet}
                  />
                  <FullDiscountSection terms={terms} />
                </div>
              </td>
            </tr>
          )}

          {/* ── ردیف پایانی: چک‌ها، وام‌ها و بلوک رسمیت ──
              جدا از ردیف ترم‌ها تا اگر جای کافی نبود، یک‌جا به صفحهٔ بعد برود
              و بین دو نیمه نشکند. */}
          {(cheques.length > 0 || loans.length > 0 || !!verifyBlock) && (
            <tr className="tr-doc-row">
              <td className="tr-doc-cell">
                <div className="space-y-3 px-4 pb-4">

        {/* ── چک‌ها ── */}
        {cheques.length > 0 && (
          <div className="tr-breakdown break-inside-avoid">
            <h3 className="mb-1 border-b-2 border-slate-800 pb-1 text-[12px] font-black text-slate-900">چک‌های دانشجو</h3>
            <table className="tr-fin-list w-full border-collapse border border-slate-700 text-center text-3xs rt">
              <caption className="sr-only">چک‌های دانشجو</caption>
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th scope="col" className="border border-slate-300 px-1 py-1">شمارهٔ چک</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">بانک</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">مبلغ (ریال)</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">سررسید</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {cheques.map((c) => (
                  <tr key={c.id}>
                    <td className="border border-slate-300 px-1 py-1">{faDigits(c.chequeNo || '—')}</td>
                    <td className="border border-slate-300 px-1 py-1">{c.bankName || '—'}</td>
                    <td className="border border-slate-300 px-1 py-1 font-bold">{fa(toNum(c.amount))}</td>
                    <td className="border border-slate-300 px-1 py-1">{jdate(c.dueDate)}</td>
                    <td className="border border-slate-300 px-1 py-1">
                      {c.status === 'CLEARED' ? 'وصول‌شده' : c.status === 'BOUNCED' ? 'برگشتی' : c.status === 'CANCELLED' ? 'باطل‌شده' : 'در انتظار وصول'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ── وام‌ها ── */}
        {loans.length > 0 && (
          <div className="tr-breakdown break-inside-avoid">
            <h3 className="mb-1 border-b-2 border-slate-800 pb-1 text-[12px] font-black text-slate-900">وام‌های دانشجو</h3>
            <table className="tr-fin-list w-full border-collapse border border-slate-700 text-center text-3xs rt">
              <caption className="sr-only">وام‌های دانشجو</caption>
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th scope="col" className="border border-slate-300 px-1 py-1">نوع وام</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">پرداخت‌کننده</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">مبلغ (ریال)</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">اقساط</th>
                  <th scope="col" className="border border-slate-300 px-1 py-1">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td className="border border-slate-300 px-1 py-1">{l.productTitle || '—'}</td>
                    <td className="border border-slate-300 px-1 py-1">{l.lender || '—'}</td>
                    <td className="border border-slate-300 px-1 py-1 font-bold">{fa(toNum(l.amount))}</td>
                    <td className="border border-slate-300 px-1 py-1">{l.installments != null ? fa(l.installments) : '—'}</td>
                    <td className="border border-slate-300 px-1 py-1">
                      {l.status === 'ACTIVE' ? 'فعال' : l.status === 'SETTLED' ? 'تسویه‌شده' : 'لغوشده'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* بلوک رسمیت: QR استعلام برخط + نشانی — برای کارشناس/ادمین همیشه و برای
            دانشجو فقط در نسخهٔ تأییدشده (official). */}
        {(isFinance || official) && verifyBlock ? <div className="tr-fin-verify">{verifyBlock}</div> : null}

                </div>
              </td>
            </tr>
          )}

          {/* ── ردیفِ پایانی: «جمع کل دوره» ──
              در سندِ سما این بلوک آخرین بخشِ سند است (درخواست کاربر)، پس
              اینجا — بعد از ریزِ ترم‌ها و بعد از چک‌ها/وام‌ها — می‌آید و
              قبل از پاصفحهٔ امضا می‌نشیند. */}

        </tbody>
        <tfoot>
          <tr>
            <td className="tr-doc-cell tr-signatures">
              {/* ── امضا و مهر (در پایین هر صفحهٔ چاپ تکرار می‌شود) ── */}
              <div className="grid grid-cols-3 gap-2 px-4 pb-4 pt-3 text-center text-3xs text-slate-600">
                <div>
                  <p className="mb-8 font-medium">کارشناس امور مالی</p>
                  <div className="border-t border-slate-400 pt-1">نام و امضا</div>
                </div>
                <div>
                  <p className="mb-8 font-medium">مهر ادارهٔ مالی</p>
                  <div className="border-t border-slate-400 pt-1">مهر</div>
                </div>
                <div>
                  <p className="mb-8 font-medium">مدیر مالی</p>
                  <div className="border-t border-slate-400 pt-1">نام و امضا</div>
                </div>
              </div>
              {/* فوتر صادرکننده — در پاصفحه تکرار می‌شود تا روی هر برگهٔ چاپی
                  معلوم باشد چه کسی سند را صادر/چاپ کرده (درخواست کاربر) */}
              {issuerName ? (
                <div className="border-t border-slate-300 px-4 py-1 text-[12px] text-slate-600 print:text-black">
                  چاپ/صدور توسط: <span className="font-bold">{issuerName}</span>{issuerRole ? ` — ${issuerRole}` : ''} · سامانهٔ آفاق
                </div>
              ) : null}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

