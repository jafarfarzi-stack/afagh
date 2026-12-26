import Link from 'next/link';
import { count, desc, eq } from 'drizzle-orm';
import { requireRole } from '@/lib/auth';
import { db } from '@/db';
import { degree_level_configs, students } from '@/db/schema';
import { currentExpertFilters, scopedMajorIds } from '@/lib/expert-scope';
import { getFilterOptions, allowedReportKinds } from './actions';
import { ALL_REPORT_KINDS } from './report-helpers';
import { getCurrentUniversity } from '@/lib/university-scope';
import { getStudentReportOptions, parseStudentReportFilters, reportWasRun, runStudentReport } from '../students/report-data';
import ReportPanel from '../students/ReportPanel';
import ReportsClient from './ReportsClient';

export const dynamic = 'force-dynamic';

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; term?: string; courseCode?: string; rep?: string; rep_year?: string; rep_major?: string; rep_degree?: string; rep_status?: string; rep_q?: string }>;
}) {
  const user = await requireRole(['ADMIN', 'EDU_EXPERT', 'ARCHIVE_EXPERT', 'MILITARY_OFFICER']);

  const currentUniversity = await getCurrentUniversity();
  const currentUniversityId = currentUniversity?.id ?? null;

  const opts = await getFilterOptions({ universityId: currentUniversityId, signerForm: 'edu-report' });
  const allowed = await allowedReportKinds(ALL_REPORT_KINDS);

  // پیش‌تنظیم از لینک بیرونی (مثل دکمهٔ «لیست دانشجویان» در مدیریت جلسات درس)
  const sp = await searchParams;
  const initialKind = sp?.kind && ALL_REPORT_KINDS.includes(sp.kind) ? sp.kind : undefined;
  const initialExtra = sp?.courseCode ? { courseCode: sp.courseCode } : undefined;

  // ── گزارش‌گیری از فهرست دانشجویان (منتقل‌شده از صفحهٔ دانشجویان به ماژول گزارش‌ها) ──
  const repFilters = parseStudentReportFilters(sp as unknown as Record<string, unknown>);
  const repRan = reportWasRun(sp as unknown as Record<string, unknown>);
  const repScope = user.roles.includes('EDU_EXPERT')
    ? await scopedMajorIds(await currentExpertFilters().catch(() => null), currentUniversityId).catch(() => null)
    : null;
  const repDegrees = await db
    .select({ id: degree_level_configs.id, title: degree_level_configs.title })
    .from(degree_level_configs)
    .orderBy(degree_level_configs.id);
  const repStatusRows = await db
    .select({ status: students.status, n: count() })
    .from(students)
    .where(currentUniversityId ? eq(students.universityId, currentUniversityId) : undefined)
    .groupBy(students.status)
    .orderBy(desc(count()));
  const [repOptions, repResult] = await Promise.all([
    getStudentReportOptions(currentUniversityId).catch(() => ({ years: [] as number[], majorNames: [] as string[] })),
    repRan
      ? runStudentReport(
          repFilters,
          currentUniversityId,
          repScope,
          200,
          repDegrees.find(d => d.id === repFilters.degreeLevelId)?.title ?? null,
        ).catch(() => null)
      : Promise.resolve(null),
  ]);
  const csvParams = new URLSearchParams();
  if (repFilters.year) csvParams.set('rep_year', String(repFilters.year));
  if (repFilters.major) csvParams.set('rep_major', repFilters.major);
  if (repFilters.degreeLevelId) csvParams.set('rep_degree', String(repFilters.degreeLevelId));
  if (repFilters.status) csvParams.set('rep_status', repFilters.status);
  if (repFilters.q) csvParams.set('rep_q', repFilters.q);
  const csvQs = csvParams.toString();
  const csvHref = `/admin/students/report${csvQs ? `?${csvQs}` : ''}`;

  return (
    <div className="space-y-4">
      <div className="card !p-4 bg-white border-slate-300 shadow-sm flex items-center justify-between">
        <div>
          <h1 className="text-base font-extrabold text-slate-900"><span aria-hidden="true">📑</span> مرکز گزارش‌های آموزشی (سما)</h1>
          <p className="text-xs text-slate-500 mt-0.5">فعال ترم، خلاصه وضعیت، تفکیک دانشکده/رشته، مشروطی، برترها، تکمیلی... — همه صفحه‌بندی‌شده با خروجی Excel</p>
        </div>
        <Link
          href="/admin/reports/enrollment-kpi"
          prefetch={false}
          className="shrink-0 rounded-xl bg-indigo-700 hover:bg-indigo-800 px-3 py-2 text-xs font-extrabold text-white shadow-sm transition"
        >
          
          <span aria-hidden="true">📊</span> KPI آمار ثبت‌نام ترم
        </Link>
      </div>
      <ReportPanel
        years={repOptions.years}
        majorNames={repOptions.majorNames}
        degrees={repDegrees}
        statuses={repStatusRows.map(r => ({ status: r.status, n: Number(r.n) }))}
        filters={repFilters}
        ran={repRan}
        result={repResult}
        csvHref={csvHref}
      />
      <ReportsClient
        opts={opts}
        initialUniversityId={currentUniversityId ?? 0}
        allowedKinds={allowed}
        scope="edu"
        initialKind={initialKind}
        initialTerm={sp?.term}
        initialExtra={initialExtra}
      />
    </div>
  );
}
