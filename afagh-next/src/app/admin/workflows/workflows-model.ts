// ════════════════════════════════════════════════════════════════════════
//  مدل و برچسب‌های صفحهٔ گردش‌کار اداری — تایپ‌ها، نقشه‌های وضعیت/نقش و roleLabel
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AdminWorkflowsClient؛ بدون هیچ import)
//  در AdminWorkflowsClient بازصادر (re-export) می‌شوند.
// ════════════════════════════════════════════════════════════════════════

export interface ProcessStepDef {
 id?: number;
 stepOrder: number;
 title: string;
 stepType: 'USER' | 'AUTO_INTEGRATION' | 'PARALLEL_GATEWAY';
 roleCode: string;
 slaHours: number;
 timeoutAction: 'ESCALATE' | 'AUTO_APPROVE' | 'AUTO_REJECT' | 'NOTIFY';
 timeoutEscalateToRole?: string;
}

export interface ProcessItem {
 id: number;
 code: string;
 title: string;
 category: string;
 description: string;
 feeAmount: number;
 formSchema: any[];
 steps: ProcessStepDef[];
}

/** پیش‌نویسِ فرآیند در حالت ویرایش/ساخت — id تا پیش از ذخیره وجود ندارد */
export type ProcessDraft = Omit<ProcessItem, 'id'> & { id?: number };

export interface RequestInboxItem {
 id: number;
 trackingCode: string;
 studentName: string;
 studentCode: string;
 /** شناسهٔ دانشجو — برای میان‌بر پروندهٔ مالی در درخواست‌های FINANCE_STATEMENT */
 studentId?: number | null;
 processTitle: string;
 processCode: string;
 status: string;
 created: string | null;
 currentStepTitle?: string;
 currentRoleCode?: string;
 slaHours?: number;
 hoursElapsed: number;
 isBreached: boolean;
 formData: any;
 satisfactionScore?: number | null;
 certificateNumber?: string | null;
 digitalStampHash?: string | null;
 /** هدف تخصیص‌یافتهٔ درخواست (رشته/مقطع/گروه/وضعیت تحصیلی) */
 targets?: {
  targetMajorId?: number | null;
  targetDegreeLevel?: string | null;
  targetField?: string | null;
  targetGroup?: string | null;
  targetAcademicStatus?: string | null;
 } | null;
 checkpoints: {
 id: number;
 departmentCode: string;
 departmentTitle: string;
 isCleared: number;
 notes?: string | null;
 }[];
 logs: {
 id: number;
 stepTitle: string;
 actorRole: string;
 action: string;
 notes: string;
 assignedAt: string | null;
 completedAt: string | null;
 }[];
}

export interface AnalyticsData {
 summary: {
 totalRequests: number;
 activeRequests: number;
 approvedRequests: number;
 rejectedRequests: number;
 bounceRatePercent: number;
 avgSatisfaction: number;
 };
 heatmap: {
 processId: number;
 processCode: string;
 processTitle: string;
 stepId: number;
 stepTitle: string;
 roleCode: string;
 targetSlaHours: number;
 avgDurationHours: number;
 pendingCount: number;
 breachCount: number;
 statusLevel: 'NORMAL' | 'WARNING' | 'BOTTLENECK';
 }[];
 departmentQueues: {
 roleCode: string;
 roleTitleFa: string;
 pendingCount: number;
 oldestPendingHours: number;
 avgWaitHours: number;
 }[];
 staffKpiList: {
 staffId?: number;
 actorRole: string;
 fullName: string;
 totalResolved: number;
 avgMttrHours: number;
 slaAdherencePercent: number;
 escalationCount: number;
 avgCsatScore: number;
 productivityScore: number;
 }[];
 urgentCases?: {
 requestId: number;
 trackingCode: string;
 studentName: string;
 processTitle: string;
 currentStepTitle: string;
 roleCode: string;
 slaHours: number;
 hoursElapsed: number;
 hoursRemaining: number;
 isBreached: boolean;
 priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
 }[];
 facultyReports?: {
 facultyId: number;
 facultyName: string;
 departmentsCount: number;
 totalRequests: number;
 avgMttrHours: number;
 slaCompliancePercent: number;
 csatScore: number;
 bounceRatePercent: number;
 efficiencyGrade: 'A+' | 'A' | 'B' | 'C';
 }[];
}

export interface RequestPolicyItem {
 processId: number;
 windowStartAt: string | null;
 windowEndAt: string | null;
 maxCountPerTerm: number | null;
 maxUnits: number | null;
 firstTermFee: number | null;
 maxSemesters: number | null;
 smsMaxLength: number | null;
 preventDuplicateOpen: boolean;
 prereqProcessCode: string | null;
 isActive: boolean;
}

export interface AdminWorkflowsClientProps {
 processes: ProcessItem[];
 inbox: RequestInboxItem[];
 /** فهرست رشته‌ها برای دراپ‌داون «تخصیص هدف» */
 majors?: Array<{ id: number; name: string; majorCode?: string }>;
 policies?: RequestPolicyItem[];
 analytics: AnalyticsData;
}

export const statusFa: Record<string, string> = {
 SUBMITTED: 'ثبت‌شده (در انتظار اقدام)',
 IN_REVIEW: 'در گردش و بررسی',
 APPROVED: 'تأیید نهایی شده ✓',
 REJECTED: 'ردشده ✗',
 RETURNED: 'بازگشت جهت اصلاح',
 DRAFT: 'پیش‌نویس',
 READY_TO_PRINT: 'آمادهٔ چاپ',
 CANCELLED: 'لغوشده',
 EXPIRED: 'منقضی شده',
};

export const statusBadge: Record<string, string> = {
 SUBMITTED: 'bg-amber-100 text-amber-900 border-amber-300 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200',
 IN_REVIEW: 'bg-sky-100 text-sky-900 border-sky-300 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200',
 APPROVED: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
 REJECTED: 'bg-red-100 text-red-900 border-red-300 dark:border-red-800 dark:bg-red-950 dark:text-red-200',
 RETURNED: 'bg-purple-100 text-purple-900 border-purple-300 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-200',
 DRAFT: 'bg-slate-100 text-slate-600 border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
 READY_TO_PRINT: 'bg-teal-100 text-teal-900 border-teal-300 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200',
 CANCELLED: 'bg-slate-100 text-slate-500 border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400',
 EXPIRED: 'bg-slate-100 text-slate-600 border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400',
};

export const roleFa: Record<string, string> = {
 SUPERVISOR: 'استاد راهنما',
 DEPARTMENT_HEAD: 'مدیر گروه آموزشی',
 EDU_EXPERT: 'کارشناس آموزش کل',
 FINANCE_EXPERT: 'کارشناس امور مالی',
 LIBRARY_STAFF: 'مسئول کتابخانه مرکزی',
 WELFARE_STAFF: 'صندوق رفاه دانشجویی',
 LAB_STAFF: 'مسئول آزمایشگاه / کارگاه',
 GRADUATION_EXPERT: 'کارشناس فارغ‌التحصیلی',
 VICE_CHANCELLOR: 'معاونت آموزشی و تحصیلات تکمیلی',
 MULTI_CHECKPOINT: 'تسویه حساب موازی',
 SYSTEM_BOT: 'موتور هوشمند سیستمی',
 PROFESSOR: 'استاد درس',
  STUDENT: 'دانشجو',
  DEP_HEAD: 'مدیر گروه آموزشی',
  BYPASS: 'بدون نیاز به ارجاع',
};

export const stepTypeFa: Record<string, string> = {
  USER: 'کاربر',
  USER_TASK: 'کاربر',
  APPROVAL: 'تأیید',
  AUTO_INTEGRATION: 'یکپارچه‌سازی خودکار',
  PARALLEL_GATEWAY: 'دروازهٔ موازی',
};

export const timeoutActionFa: Record<string, string> = {
  ESCALATE: 'ارجاع به مقام بالاتر',
  AUTO_APPROVE: 'تأیید خودکار',
  AUTO_REJECT: 'رد خودکار',
  NOTIFY: 'فقط اطلاع‌رسانی',
};

export const fieldTypeFa: Record<string, string> = {
  text: 'متن',
  textarea: 'متن بلند',
  select: 'انتخابی',
  number: 'عدد',
  date: 'تاریخ',
  file: 'فایل',
};

export const roleLabel = (code?: string | null, fallback = '—'): string => {
  if (!code) return fallback;
  const key = code.trim();
  return roleFa[key] ?? roleFa[key.toUpperCase()] ?? fallback;
};
