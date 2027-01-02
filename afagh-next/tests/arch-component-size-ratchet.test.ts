/**
 * ════════════════════════════════════════════════════════════════════════
 *  راچت اندازهٔ کامپوننت‌ها (اقدام ۴ موج ۲ — فاز ۳: تجزیهٔ مگاکامپوننت‌ها)
 *
 *  چرا وجود دارد:
 *    ممیزی: مگاکامپوننت‌های ۲٬۳۴۱/۱٬۶۷۸/۱٬۶۲۲ خطی مانع نگهداری‌اند و هدف
 *    «هر مؤلفه کمتر از ۴۰۰ خط» است. تجزیه تدریجی است؛ این گارد تضمین می‌کند
 *    فایل‌های بزرگ فقط کوچک شوند، هرگز بزرگ‌تر:
 *      ۱) سقف ثابت برای مگاکامپوننت‌های شناخته‌شده (کاهش ⇢ سقف را کم کنید).
 *      ۲) هیچ فایل تازه/ناشناخته‌ای بالای ۱۳۰۰ خط نباشد.
 *      ۳) ماژول‌های استخراج‌شدهٔ AdmissionsClient هرکدام ≤ ۴۰۰ خط.
 *    StudentsManagerClient عمداً در فهرست نیست: کاربر هم‌زمان رویش کار می‌کند.
 *  بدون نیاز به DB/Redis.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const NEXT = process.cwd();
const SRC = path.join(NEXT, 'src');

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

function walk(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.name.endsWith('.tsx')) acc.push(full);
  }
  return acc;
}

const lineCount = (f: string): number => (readFileSync(f, 'utf8').match(/\n/g) ?? []).length;

// ── ۱) سقف مگاکامپوننت‌های شناخته‌شده (کاهش ⇢ سقف را پایین بیاورید) ──
const KNOWN_MEGA: Record<string, number> = {
  // ۱۹۳۵ → ۱۷۶۱ (roster.ts + Props) → ۱۵۱۵ (AttendanceEmptyState + MakeupSessionsPanel) — فاز ۳
  'src/app/professor/attendance/ProfessorAttendanceClient.tsx': 1515,
  // ۲۲۸۳ → ۱۹۱۲ → ۱۵۹۱ → ۱۴۶۵ (StagingGrid) — فاز ۳
  'src/app/admin/admissions/AdmissionsClient.tsx': 1465,
// ۱۸۵۱ → ۱۶۷۱ (enroll-model + TempWeeklySchedule) → ۱۴۲۷ (EnrolledCourses/EnrollResultPanel/HigherTermCourses) (فاز ۳)
  'src/app/student/enroll/EnrollClient.tsx': 1427,
// ۱۸۰۳ → ۱۵۹۹ → ۱۳۴۲ → ۱۲۵۹ (WorkflowAnalyticsTab + WorkflowDetailModal) (فاز ۳)
  'src/app/admin/workflows/AdminWorkflowsClient.tsx': 1259,
// ۱۷۳۸ → ۱۲۸۹ پس از استخراج مدل/کمکی‌های مشترک و تب حساب‌ها به accounting-shared.tsx و AccountsTab.tsx (فاز ۳)
  'src/app/admin/accounting/AccountingClient.tsx': 1289,
// ۱۶۷۸ → ۱۴۳۱ (report-cards) → ۱۲۲۵ (report-column-utils + ReportColumnPicker) (فاز ۳)
  'src/app/admin/reports/ReportsClient.tsx': 1225,
  // ۱۶۴۴ → ۱۵۱۷ پس از استخراج مودال بارگذاری گروهی به ExamBulkImportModal.tsx (فاز ۳)
  'src/app/admin/online-exams/[id]/ExamBuilderClient.tsx': 1517,
  // ۱۴۴۴ → ۱۲۰۰ پس از استخراج تب شبیه‌ساز به RegulationSimulator.tsx (فاز ۳)
  'src/app/admin/regulations/RegulationsClient.tsx': 1200,
  // ۱۴۲۵ → ۱۱۳۹ پس از استخراج قالب‌های پیش‌فرض و تایپ‌ها به template-data.ts (فاز ۳)
  'src/app/admin/templates/TemplateEngineClient.tsx': 1139,
  // ۱۴۰۰ → ۱۰۲۱ پس از استخراج بلوک‌های پایانی و helperهای مشترک (فاز ۳)
  'src/components/FinancialTranscript.tsx': 1021,
};

// فایل‌هایی که فعلاً از راچت مستثنا هستند (کاربر هم‌زمان ویرایش می‌کند)
const EXEMPT = new Set<string>([
  'src/app/admin/students/StudentsManagerClient.tsx',
]);

const UNLISTED_MAX = 1300;

const tsxFiles = walk(SRC);
const relOf = (f: string) => path.relative(NEXT, f).split(path.sep).join('/');

for (const [rel, cap] of Object.entries(KNOWN_MEGA)) {
  const full = path.join(NEXT, rel);
  let n = -1;
  try { n = lineCount(full); } catch { /* فایل حذف/جابه‌جا شده */ }
  ok(n >= 0 && n <= cap,
    `${rel}: ${n} ≤ سقف ${cap}${n > cap ? ' (رشد ممنوع — تجزیه کنید)' : ''}`);
}

const unlistedViolations = tsxFiles
  .map((f) => ({ rel: relOf(f), n: lineCount(f) }))
  .filter((x) => !(x.rel in KNOWN_MEGA) && !EXEMPT.has(x.rel) && x.n > UNLISTED_MAX);
ok(unlistedViolations.length === 0,
  `هیچ فایل ناشناخته‌ای بالای ${UNLISTED_MAX} خط نیست`
  + (unlistedViolations.length ? ' — متخلف: ' + unlistedViolations.map((x) => `${x.rel}(${x.n})`).join(', ') : ''));

// ── ۲) ماژول‌های استخراج‌شده (Admissions + حضور استاد) ≤ ۴۰۰ خط ──
const EXTRACTED = [
  'src/app/admin/admissions/types.ts',
  'src/app/admin/admissions/columns.ts',
  'src/app/admin/admissions/ManualAdmissionTab.tsx',
  'src/app/admin/admissions/IrandocTestTab.tsx',
  'src/app/admin/admissions/IdFormulaTab.tsx',
  'src/app/admin/admissions/FormulaModelLibrary.tsx',
  'src/app/professor/attendance/roster.ts',
  'src/app/student/enroll/enroll-model.ts',
  'src/app/student/enroll/TempWeeklySchedule.tsx',
  'src/app/admin/workflows/workflows-model.ts',
  'src/app/admin/accounting/accounting-shared.tsx',
  'src/app/admin/accounting/AccountsTab.tsx',
  'src/app/admin/reports/report-cards.ts',
  'src/app/admin/online-exams/[id]/ExamBulkImportModal.tsx',
  'src/app/admin/regulations/RegulationSimulator.tsx',
  'src/app/admin/templates/template-data.ts',
  'src/components/transcript-shared.tsx',
  'src/components/TranscriptCompactSections.tsx',
  'src/app/professor/attendance/AttendanceEmptyState.tsx',
  'src/app/professor/attendance/MakeupSessionsPanel.tsx',
  'src/app/student/enroll/EnrolledCourses.tsx',
  'src/app/student/enroll/EnrollResultPanel.tsx',
  'src/app/student/enroll/HigherTermCourses.tsx',
  'src/app/admin/workflows/WorkflowAnalyticsTab.tsx',
  'src/app/admin/admissions/StagingGrid.tsx',
  'src/app/admin/workflows/WorkflowDetailModal.tsx',
  'src/app/admin/reports/report-column-utils.ts',
  'src/app/admin/reports/ReportColumnPicker.tsx',
];
for (const rel of EXTRACTED) {
  const full = path.join(NEXT, rel);
  let n = -1;
  try { n = (readFileSync(full, 'utf8').match(/\n/g) ?? []).length; } catch { /* missing */ }
  ok(n >= 0 && n <= 400, `ماژول استخراج‌شده ${rel}: ${n} ≤ ۴۰۰ خط`);
}

console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
if (fail > 0) process.exit(1);
