// ════════════════════════════════════════════════════════════════════════
//  منطق خالصِ حضور و غیاب استاد — تایپ‌ها، برچسب‌ها و helperهای روستر
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از ProfessorAttendanceClient؛ بدون هیچ import)
//  در ProfessorAttendanceClient بازصادر (re-export) می‌شوند تا importکننده‌های
//  قبلی دست‌نخورده بمانند.
// ════════════════════════════════════════════════════════════════════════

export interface StudentInfo {
  id: number;
  studentCode: string;
  fullName: string;
  /** نام خانوادگی — کلید مرتب‌سازی «نام خانوادگی»؛ نبودش از واژهٔ دوم fullName گرفته می‌شود */
  lastName?: string;
}

export interface StudentSessionAttendance {
  status: 'PRESENT' | 'ABSENT' | 'EXCUSED' | 'LATE';
  lateMinutes?: number;
  note?: string;
}

export interface ClassSessionItem {
  id: number;
  sessionNo: number;
  sessionDate: string; // e.g. '۱۴۰۵/۰۷/۰۵'
  startTime: string;   // e.g. '۰۸:۰۰'
  endTime: string;     // e.g. '۱۰:۰۰'
  roomName: string;    // e.g. 'کلاس ۳۰۱ (سمعی و بصری)'
  topic: string;
  isHeld: boolean;
  isMakeUp: boolean;
  replacedSessionNo?: number;
  professorStatus: 'VERIFIED_PRESENT' | 'ABSENT' | 'UPCOMING' | 'APPROVED_MAKEUP';
  verificationDetail: string;
  professorCheck?: { verificationMethod: string; ipAddress: string | null; recordedAt: string | null } | null;
  studentStatuses: { [studentId: number]: StudentSessionAttendance };
}

export interface AttendanceCourseOffering {
  id: number;
  code: string;
  title: string;
  groupNumber: number;
  units: number;
  roomName: string;
  scheduleTime: string;
  hasSchedules?: boolean;
  canGenerate?: boolean;
  /** این کلاس ادغامی است — چند عرضه در یک جلسهٔ فیزیکی */
  merged?: boolean;
  /** چند عرضه در این کلاس ادغام شده‌اند */
  memberCount?: number;
  students: StudentInfo[];
  sessions: ClassSessionItem[];
}

export interface MakeupSessionRecord {
  id: number;
  offeringId: number;
  courseTitle: string;
  groupNumber: number;
  professorName: string;
  replacedSessionNo: number | null;
  sessionDate: string;
  sessionTime: string;
  roomName: string;
  topic: string;
  reason: string;
  status: 'APPROVED_DIRECT' | 'PENDING_EDUCATION' | 'APPROVED_BY_EDUCATION' | 'REJECTED';
  allocatedAt: string;
}

export const faNum = (n: any) => (n === null || n === undefined ? '—' : String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]));

/**
 * کلیدِ مقایسه/مرتب‌سازیِ تاریخ شمسی: ارقام فارسی/عربی → لاتین، جداکننده
 * (`-`/`.`) → `/` و صفرزنی ماه/روز — خروجی همیشه `'YYYY/MM/DD'`.
 *
 * چرا لازم است (سه باگ قبلی):
 *  ① سرور تاریخها را با `faDigits` میفرستاد و `Number('۱۴۰۵')` برابر `NaN`
 *     بود ⇒ مرتب‌سازیِ ترتیب روزها بی‌اثر میشد؛
 *  ② مقایسهٔ خامِ ورودی کاربر با `todayJalali` وقتی ارقام فارسی بود نتیجهٔ
 *     غلط میداد (ثبت جلسهٔ جبرانی در گذشته ممکن بود)؛
 *  ③ جداکنندهٔ `-` نرمال نمیشد و رکورد با `eq(sessionDate,'YYYY/MM/DD')`
 *     در `room-session-lookup`/`attendance-control`/`moodle-bbb` پیدا نمیشد.
 */
export function jalaliKey(d: string | null | undefined): string {
  const s = String(d ?? '')
    .replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
    .replace(/[٠-٩]/g, ch => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
    .trim();
  const p = s.split(/[/\-.]/);
  if (p.length !== 3 || p.some(x => !/^\d{1,4}$/.test(x))) return s;
  return `${p[0].padStart(4, '0')}/${p[1].padStart(2, '0')}/${p[2].padStart(2, '0')}`;
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED' | 'LATE';
export type RosterStatusFilter = 'ALL' | AttendanceStatus | 'UNMARKED';
export type RosterSortKey = 'ROW' | 'NAME' | 'CODE' | 'STATUS';
export type RosterSortDir = 'ASC' | 'DESC';

export function normalizeRosterText(s: string | null | undefined): string {
  return String(s ?? '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[ً-ٰٖ]/g, '')
    .replace(/‌/g, ' ')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function rosterMatchesQuery(student: StudentInfo, query: string | null | undefined): boolean {
  const q = normalizeRosterText(query);
  if (!q) return true;
  const compact = q.replace(/\s+/g, '');
  const name = normalizeRosterText(student.fullName);
  const code = normalizeRosterText(student.studentCode);
  return (
    name.includes(q) ||
    code.includes(q) ||
    name.replace(/\s+/g, '').includes(compact) ||
    code.replace(/\s+/g, '').includes(compact)
  );
}

export function filterRoster(
  students: StudentInfo[],
  statuses: { [studentId: number]: StudentSessionAttendance },
  query: string | null | undefined,
  statusFilter: RosterStatusFilter,
): StudentInfo[] {
  return students.filter(st => {
    const rec = statuses[st.id];
    if (statusFilter === 'UNMARKED') {
      if (rec) return false;
    } else if (statusFilter !== 'ALL' && rec?.status !== statusFilter) {
      return false;
    }
    return rosterMatchesQuery(st, query);
  });
}

const ROSTER_STATUS_RANK: { [k: string]: number } = { PRESENT: 0, LATE: 1, EXCUSED: 2, ABSENT: 3 };

/**
 * برچسب/رنگ **وضعیت فعلی** هر دانشجو در این جلسه.
 *
 * درخواست کاربر: دکمهٔ وضعیت در فهرست کارتی موبایل باید وضعیتِ ثبت‌شده را
 * نشان دهد نه «اقدام بعدی»؛ پیش‌تر متنِ «غایب/حاضر» (اقدام بعدی) با رنگِ
 * وضعیت فعلی نمایش داده می‌شد یعنی کادر سبز بود ولی نوشته «غایب» می‌خواند.
 * `title`/`aria-label` همچنان «اقدام بعدی» را می‌گویند تا برای صفحه‌خوان
 * روشن باشد با کلیک چه اتفاقی می‌افتد.
 */
export const ROSTER_STATUS_UI: { [k: string]: { label: string; className: string } } = {
  PRESENT: { label: 'حاضر', className: 'bg-emerald-100 text-emerald-800 ring-1 ring-inset ring-emerald-300' },
  ABSENT: { label: 'غایب', className: 'bg-rose-600 text-white' },
  EXCUSED: { label: 'موجه', className: 'bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300' },
  LATE: { label: 'تأخیر', className: 'bg-sky-100 text-sky-900 ring-1 ring-inset ring-sky-300' },
};
export const ROSTER_STATUS_UNMARKED = { label: 'ثبت‌نشده', className: 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-300' };

export function sortRoster(
  students: StudentInfo[],
  statuses: { [studentId: number]: StudentSessionAttendance },
  sortKey: RosterSortKey,
  sortDir: RosterSortDir,
  baseOrder?: Map<number, number>,
): StudentInfo[] {
  const order = baseOrder ?? new Map(students.map((s, i): [number, number] => [s.id, i]));
  const dir = sortDir === 'DESC' ? -1 : 1;
  const ranked = (id: number) => {
    const st = statuses[id]?.status;
    return st === undefined ? 4 : (ROSTER_STATUS_RANK[st] ?? 4);
  };
  return [...students].sort((a, b) => {
    let c = 0;
    if (sortKey === 'NAME') {
      // مرتب‌سازی بر اساس نام خانوادگی؛ در تساوی، نام کامل ملاک است
      const lastNameOf = (s: StudentInfo) => {
        const explicit = s.lastName?.trim();
        if (explicit) return normalizeRosterText(explicit);
        const tail = s.fullName.trim().replace(/^\S+\s*/, '');
        return tail ? normalizeRosterText(tail) : normalizeRosterText(s.fullName);
      };
      c = lastNameOf(a).localeCompare(lastNameOf(b), 'fa')
        || normalizeRosterText(a.fullName).localeCompare(normalizeRosterText(b.fullName), 'fa');
    }
    else if (sortKey === 'CODE') c = normalizeRosterText(a.studentCode).localeCompare(normalizeRosterText(b.studentCode), 'fa', { numeric: true });
    else if (sortKey === 'STATUS') c = ranked(a.id) - ranked(b.id);
    else c = (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
    if (c !== 0) return c * dir;
    return (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
  });
}

export function buildBulkStatuses(
  students: StudentInfo[],
  prev: { [studentId: number]: StudentSessionAttendance },
  status: AttendanceStatus,
): { [studentId: number]: StudentSessionAttendance } {
  const next: { [studentId: number]: StudentSessionAttendance } = {};
  students.forEach(st => {
    next[st.id] = {
      status,
      lateMinutes: status === 'LATE' ? prev[st.id]?.lateMinutes || 15 : undefined,
      note: prev[st.id]?.note,
    };
  });
  return next;
}

export const GENERATE_SESSIONS_FALLBACK_ERROR = 'خطای غیرمنتظره در تولید جلسات؛ لطفاً دوباره تلاش کنید و در صورت تکرار به آموزش اطلاع دهید.';

export function sanitizeGenerateError(message: unknown): string {
  const text = String(message ?? '').slice(0, 300);
  if (/failed query|insert into|\$\d|syntax error|violates |relation "|column "/i.test(text)) return GENERATE_SESSIONS_FALLBACK_ERROR;
  return text || GENERATE_SESSIONS_FALLBACK_ERROR;
}
