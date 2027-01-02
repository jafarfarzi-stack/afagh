// ════════════════════════════════════════════════════════════════════════
//  تایپ‌های مشترک صفحهٔ پذیرش (اقدام ۴ موج ۲ — فاز ۳: تجزیهٔ مگاکامپوننت)
//  از AdmissionsClient استخراج شد تا تب‌ها و ستون‌ها بدون وابستگی دوری
//  از یکدیگر import کنند.
// ════════════════════════════════════════════════════════════════════════

export interface StagingItem {
  id: number;
  fileId: number | null;
  nationalCode: string;
  fullName: string | null;
  mappedMajorId: number | null;
  mappedMajorName: string | null;
  status: string | null;
  quotaType: string | null;
  studentId: number | null;
  mobile: string | null;
  rawSanjeshData: {
    firstName?: string;
    lastName?: string;
    sanjeshCode?: string;
    quota?: string;
    rank?: number;
    mobile?: string;
    examType?: string;
    degreeLevel?: string;
    majorGroup?: string;
    /** نام رشتهٔ سنجش — مبنای پیشنهاد هوشمند نگاشت */
    majorTitle?: string;
    universityCode?: string;
  };
  /** فیلد‌های کامل فایل سنجش برای جدول «بازبینی و تأیید» */
  profile?: Record<string, string>;
  /**
   * مقطعِ واقعیِ این ردیف — از رشتهٔ نگاشت‌شده استخراج می‌شود.
   * فایل سنجش برای بعضی انواع (مثلاً فنی) فیلد مقطع را خالی می‌گذارد؛
   * پس نمی‌توان تنها به `rawSanjeshData.degreeLevel` تکیه کرد.
   */
  degreeLevelName?: string | null;
  /** شمارهٔ دانشجوییِ صادرشده (پس از «صدور شماره») */
  assignedStudentCode?: string | null;
}

export interface SanjeshMappingItem {
  id: number;
  sanjeshCode: string;
  internalMajorId: number | null;
  majorName?: string;
  sanjeshQuota: string | null;
}

export interface MajorOption {
  id: number;
  name: string;
  majorCode: string | null;
  degreeLevelId: number | null;
}

export interface DegreeLevelOption {
  id: number;
  title: string;
  code: string;
}

export interface FormulaItem {
  degreeLevelId: number | null;
  degreeTitle?: string;
  formula: string;
  currentSequence: number | null;
}

export interface ApiAuditItem {
  id: number;
  serviceName: string;
  requestUrl: string;
  responseStatus: number | null;
  durationMs: number | null;
  isSuccess: number | null;
  executedAt: string | null;
}

export interface FormulaModelItem {
  id: number;
  title: string;
  formula: string;
  note: string | null;
}

export interface AdmissionsClientProps {
  stagingList: StagingItem[];
  mappings: SanjeshMappingItem[];
  majors: MajorOption[];
  degreeLevels: DegreeLevelOption[];
  formulas: FormulaItem[];
  formulaModels: FormulaModelItem[];
  apiLogs: ApiAuditItem[];
}
