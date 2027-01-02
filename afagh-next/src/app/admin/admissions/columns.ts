// ════════════════════════════════════════════════════════════════════════
//  ستون‌های جدول‌های صف پذیرش و «بازبینی و تأیید نهایی»
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AdmissionsClient)
//
//  توجه: در AdmissionsClient پیش‌تر STAGING_COLS/REVIEW_COLS داخل بدنهٔ
//  کامپوننت ساخته می‌شدند و هر رندر آرایهٔ تازه‌ای می‌ساختند؛ حالا ثابتِ
//  ماژول‌اند (رفتار useClientTable با آرایهٔ پایدار بهتر هم می‌شود).
// ════════════════════════════════════════════════════════════════════════
import type { ColumnDef } from '@/components/DataTable';
import { maskMobile } from '@/lib/pii-mask';
import type { StagingItem } from './types';

/**
 * مقطعِ یک ردیف صف. ترتیب اولویت:
 * ۱) مقطعِ رشتهٔ نگاشت‌شدهٔ دانشگاه — همان چیزی که واقعاً پرونده را می‌سازد
 * ۲) مقطعِ اعلامی خود فایل سنجش
 * فایل سنجش «فنی» فیلد مقطع را خالی می‌فرستد، پس تکیه بر آن ستون را خالی
 * می‌گذاشت در حالی که ردیف نگاشت شده و مقطعش معلوم بود.
 */
export const degreeTitleOf = (s: any): string =>
  (s?.degreeLevelName || s?.rawSanjeshData?.degreeLevel || '').trim();

/** ستون‌های جدول صف داوطلبان (سورت + فیلتر هر ستون). */
export const STAGING_COLS: ColumnDef<StagingItem>[] = [
  { key: 'studentCode', label: 'شمارهٔ دانشجویی', get: s => s.assignedStudentCode ?? '' },
  { key: 'nationalCode', label: 'کد ملی', get: s => s.nationalCode },
  { key: 'fullName', label: 'نام و نام خانوادگی', get: s => s.fullName ?? '' },
  { key: 'sanjeshCode', label: 'کد رشته سنجش', get: s => s.rawSanjeshData?.sanjeshCode ?? '' },
  { key: 'examType', label: 'نوع آزمون', get: s => s.rawSanjeshData?.examType ?? '' },
  { key: 'degreeLevel', label: 'مقطع تحصیلی', get: s => degreeTitleOf(s) },
  { key: 'majorGroup', label: 'گروه رشته', get: s => s.rawSanjeshData?.majorGroup ?? '' },
  { key: 'major', label: 'رشته تطبیق‌یافته دانشگاه', get: s => s.mappedMajorName ?? '' },
  { key: 'quota', label: 'سهمیه پذیرش', get: s => s.rawSanjeshData?.quota ?? s.quotaType ?? '' },
  { key: 'universityCode', label: 'کد دانشگاه', get: s => s.rawSanjeshData?.universityCode ?? '' },
  { key: 'status', label: 'وضعیت تطبیق', get: s => s.status ?? '' },
];

/**
 * ستون‌های جدول «بازبینی و تأیید نهایی».
 * ستون‌های تأیید و # عمداً sortable/filterable نیستند (مقدارشان معنادار نیست).
 */
export const REVIEW_COLS: ColumnDef<StagingItem>[] = [
  { key: 'approve', label: 'تأیید', get: () => '', sortable: false, filterable: false },
  { key: 'row', label: '#', get: () => '', sortable: false, filterable: false },
  { key: 'studentCode', label: 'شمارهٔ دانشجویی', get: s => s.assignedStudentCode ?? '' },
  { key: 'nationalCode', label: 'کد ملی', get: s => s.nationalCode },
  { key: 'firstName', label: 'نام', get: s => s.profile?.firstName ?? '' },
  { key: 'lastName', label: 'نام خانوادگی', get: s => s.profile?.lastName ?? s.fullName ?? '' },
  { key: 'fatherName', label: 'نام پدر', get: s => s.profile?.fatherName ?? '' },
  {
    key: 'gender',
    label: 'جنسیت',
    get: s => (s.profile?.gender === '1' ? 'زن' : s.profile?.gender === '2' ? 'مرد' : '—'),
  },
  { key: 'degree', label: 'مقطع', get: s => degreeTitleOf(s) || s.profile?.degreeLevelTitle || '' },
  {
    key: 'sanjeshMajor',
    label: 'رشتهٔ سنجش',
    get: s => s.profile?.fieldPlaceTitle || s.profile?.fieldTitle || s.rawSanjeshData?.majorTitle || '',
  },
  { key: 'mappedMajor', label: 'رشتهٔ دانشگاه', get: s => s.mappedMajorName ?? '' },
  {
    key: 'quota',
    label: 'سهمیه',
    get: s => s.profile?.quotaAdmitTitle || s.profile?.quotaFinalTitle || s.rawSanjeshData?.quota || '',
  },
  {
    key: 'universityCode',
    label: 'کد دانشگاه',
    get: s => s.profile?.universityCode || s.rawSanjeshData?.universityCode || '',
  },
  { key: 'mobile', label: 'موبایل', get: s => maskMobile(s.profile?.mobile || s.mobile || '') },
  {
    key: 'status',
    label: 'وضعیت',
    get: s =>
      s.status === 'IMPORTED'
        ? 'ثبت قطعی'
        : s.status === 'NUMBER_ASSIGNED'
          ? 'شماره صادر شد'
          : s.status === 'RESOLVED'
            ? 'آماده'
            : 'نیازمند نگاشت',
  },
];
