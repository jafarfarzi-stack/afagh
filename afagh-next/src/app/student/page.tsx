import { and, eq, inArray } from 'drizzle-orm';
import {
  course_offerings,
  courses,
  degree_level_configs,
  enrollments,
} from '@/db/schema';
import { db } from '@/db';
import { getStudentByUser, requireRole } from '@/lib/auth';
import { getTermScope } from '@/lib/term-scope';
import { resolveDashboardTerm } from '@/lib/student-dashboard-helpers';
import { isDemoStudentUser } from '@/lib/demo-accounts';
import MessengerOnboardBanner from '@/components/MessengerOnboardBanner';
import AnnouncementsBanner from '@/components/AnnouncementsBanner';
import PanelHero from '@/components/PanelHero';
import Icon from '@/components/ui/Icon';
import QuickTile from '@/components/QuickTile';
import { getActiveAnnouncementsFor } from '@/lib/announcements';
import { listInboxForUser } from '@/lib/message-center';
import { getSetting } from '@/lib/settings';
import Link from 'next/link';
import { DemoDashboard } from './demo-sections';

export const dynamic = 'force-dynamic';

export default async function StudentDashboardPage() {
  const user = await requireRole(['STUDENT']);
  const me = await getStudentByUser(user.id);
  if (!me) return <p className="card p-6 text-center text-slate-500">پروندهٔ دانشجویی یافت نشد.</p>;

  const [termScope, demo, activeAnnouncements, levelRows, onlineExamDashboardShow] = await Promise.all([
    getTermScope(me.universityId),
    isDemoStudentUser(user.id),
    getActiveAnnouncementsFor(me.universityId ?? null, 'STUDENT').catch(() => []),
    // مقطع تحصیلی — برای اینکه کاشی‌های «استاد راهنما / پایان‌نامه» فقط به
    // دانشجوی ارشد و دکتری نشان داده شوند (کاردانی/کارشناسی پایان‌نامه ندارند).
    me.degreeLevelId
      ? db
          .select({ title: degree_level_configs.title, isGraduate: degree_level_configs.isGraduate })
          .from(degree_level_configs)
          .where(eq(degree_level_configs.id, me.degreeLevelId))
          .limit(1)
      : Promise.resolve([] as { title: string | null; isGraduate: number | null }[]),
    getSetting('ONLINE_EXAM_DASHBOARD_SHOW').catch(() => '1'),
  ]);
  const showOnlineExamCard = onlineExamDashboardShow !== '0';
  const level = levelRows?.[0];
  const isPostgraduate =
    level?.isGraduate === 1 ||
    (level?.isGraduate == null && /ارشد|دکتری|تکمیلی/.test(level?.title ?? ''));
  const { filteredTerm, term } = resolveDashboardTerm(termScope);

  if (demo) {
    return <DemoDashboard name={user.name} filteredTermTitle={filteredTerm?.title ?? null} />;
  }

  const [
    currentEnrollments,
    inboxPreview,
  ] = await Promise.all([
    term
      ? db
        .select({
          enrollmentId: enrollments.id,
          offeringId: enrollments.offeringId,
          code: courses.code,
          title: courses.title,
          units: courses.units,
          courseType: courses.courseType,
          group: course_offerings.groupNumber,
          professorId: course_offerings.professorId,
          emergencyWithdrawal: enrollments.emergencyWithdrawal,
          status: enrollments.status,
        })
        .from(enrollments)
        .innerJoin(course_offerings, eq(course_offerings.id, enrollments.offeringId))
        .innerJoin(courses, eq(courses.id, course_offerings.courseId))
        .where(
          and(
            eq(enrollments.studentId, me.id),
            eq(course_offerings.termId, term.id),
            inArray(enrollments.status, ['REGISTERED', 'FINALIZED', 'WAITLISTED', 'PENDING_COUNCIL', 'DROPPED'])
          )
        )
      : Promise.resolve([]),
    // پیش‌نمایش صندوق پیام برای «وظیفهٔ بعدی» و آمار ویترین (P1-2/P1-4) —
    // فقط شمارش خوانده‌نشده لازم است، پس صفحه‌اول با اندازهٔ ۱ گرفته می‌شود.
    me.universityId
      ? listInboxForUser(user.id, me.universityId, 1, 1).catch(() => null)
      : Promise.resolve(null),
  ]);



  // جمعِ واحد‌های ترمِ جاری — برای ویترینِ بالای صفحه (درس‌های حذف‌شده شمرده نمی‌شوند)
  const activeEnrollments = currentEnrollments.filter(c => c.status !== 'DROPPED');
  const unitsSum = activeEnrollments.reduce((s, c) => s + (Number(c.units) || 0), 0);
  const unreadCount = inboxPreview?.unreadCount ?? 0;
  const waitlistedCount = activeEnrollments.filter(c => c.status === 'WAITLISTED').length;

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* ── ویترینِ صفحهٔ اول ──
          پیش‌تر صفحه مستقیم با شبکهٔ «دسترسی سریع» شروع می‌شد و هیچ سربرگی
          نداشت؛ حالا نام/نیمسال/تعداد درس و واحد در یک بلوکِ واحد می‌آید تا
          صفحهٔ اولِ کارتابل دانشجو هم‌تراز سه کارتابل دیگر باشد. */}
      {/* سربرگِ ویترین در موبایل پنهان است (کم‌کردن اسکرول)؛ از تبلت به بالا نمایش داده می‌شود */}
      <div className="hidden sm:block">
      <PanelHero
        tone="emerald"
        icon={<Icon emoji="🎓" className="h-7 w-7" />}
        eyebrow={undefined}
        title={`سلام ${user.name.split(' ')[0]}`}
        subtitle={
          term?.title
            ? `نیمسال ${term.title} — درس‌ها، وضعیت مالی و خدمات آموزشی شما یک‌جا`
            : 'برای شما نیمسال فعالی ثبت نشده است؛ با آموزش تماس بگیرید.'
        }
        stats={[
          { label: 'درس این ترم', value: activeEnrollments.length.toLocaleString('fa-IR') },
          { label: 'واحد', value: unitsSum.toLocaleString('fa-IR') },
          ...(unreadCount > 0
            ? [{ label: 'پیام خوانده‌نشده', value: unreadCount.toLocaleString('fa-IR'), tone: 'text-rose-600' }]
            : []),
        ]}
      />
      </div>

      {/* اعلان‌های زمان‌بندی‌شدهٔ فعال دانشگاه (P1-06) */}
      <AnnouncementsBanner items={activeAnnouncements} />

      {/* وظیفهٔ بعدی (نقشهٔ موبایل P1-2): مهم‌ترین کارِ بازِ دانشجو در یک
          نوار — کلاسِ زنده، پیامِ خوانده‌نشده یا درسِ در فهرست انتظار. */}
      {(unreadCount > 0 || waitlistedCount > 0) && (
        <div className="card flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 sm:p-4">
          <p className="min-w-0 max-w-[70ch] text-sm font-bold text-emerald-950">
            <span aria-hidden="true">📌 </span>وظیفهٔ بعدی:{' '}
            {unreadCount > 0 ? (
              <>{unreadCount.toLocaleString('fa-IR')} پیام خوانده‌نشده در صندوق پیام‌های شما هست.</>
            ) : (
              <>{waitlistedCount.toLocaleString('fa-IR')} درس در فهرست انتظار انتخاب واحد دارید.</>
            )}
          </p>
          <Link prefetch={false}
            href={unreadCount > 0 ? '/student/messages' : '/student/enroll'}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-700 px-4 py-2 text-xs font-black text-white transition hover:bg-emerald-800"
          >
            {unreadCount > 0 ? 'مشاهدهٔ پیام‌ها' : 'پیگیری انتخاب واحد'}
          </Link>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. QUICK ACTION SERVICE PORTAL (میز دسترسی سریع به امکانات) */}
      {/* ========================================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-black text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <span>دسترسی سریع به درگاه‌ها و خدمات آموزشی</span>
            </h2>
            <p className="hidden sm:block text-2xs text-slate-500 mt-0.5">برای ورود به هر خدمت، روی کارت مربوطه بزنید.</p>
          </div>
          <span className="hidden sm:inline text-xs text-slate-500 font-bold">سامانه یکپارچهٔ آفاق</span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 auto-rows-fr gap-2 sm:gap-4">
          {(([
            { href: '/student/enroll', title: 'انتخاب واحد', desc: 'ثبت و مدیریت درس‌های این ترم', tint: 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100' },
            { href: '/student/exam-card', title: 'کارت آزمون', desc: 'مشاهده برنامه و کارت ورود به جلسه', tint: 'bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100' },
            ...(showOnlineExamCard ? [{ href: '/student/online-exams', title: 'آزمون آنلاین', desc: 'ورود به آزمون‌های آنلاین و مشاهدهٔ نتیجه', tint: 'bg-violet-50 border-violet-200 text-violet-900 hover:bg-violet-100' }] : []),
            { href: '/student/enroll-confirm', title: 'تأییدیه', desc: 'بررسی وضعیت تأیید انتخاب واحد', tint: 'bg-lime-50 border-lime-200 text-lime-900 hover:bg-lime-100' },
            { href: '/student/transcript', title: 'کارنامه', desc: 'مشاهده نمرات و وضعیت تحصیلی', tint: 'bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100', badge: 'رسمی' },
            { href: '/student/virtual-classes', title: 'کلاس آنلاین', desc: 'ورود به کلاس برخط و مشاهده جلسات', tint: 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100', badge: 'BBB زنده', badgePulse: true },
            { href: '/student/schedule', title: 'برنامه و آزمون', desc: 'برنامه هفتگی کلاس‌ها و امتحانات', tint: 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100', badge: 'تقویم شمسی' },
            { href: '/student/requests', title: 'میز خدمات', desc: 'ثبت و پیگیری درخواست‌های آموزشی', tint: 'bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100', badge: 'سجاد BPM' },
            { href: '/student/chart', title: 'چارت درسی', desc: 'مسیر گذراندن درس‌ها و پیشرفت', tint: 'bg-rose-50 border-rose-200 text-rose-900 hover:bg-rose-100', badge: 'سرفصل‌ها' },
            ...(isPostgraduate ? [
              { href: '/student/thesis-supervisor', title: 'انتخاب استاد راهنما', desc: 'انتخاب استاد و پیگیری درخواست', tint: 'bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100', badge: 'تحصیلات تکمیلی' },
              { href: '/student/thesis-proposal', title: 'پایان‌نامه و پروپوزال', desc: 'ثبت و پیگیری پیشنهاد و پروپوزال', tint: 'bg-violet-50 border-violet-200 text-violet-900 hover:bg-violet-100', badge: 'پایان‌نامه' },
            ] : []),
            { href: '/student/documents', title: 'مدارک', desc: 'دانلود و پیگیری مدارک', tint: 'bg-slate-50 border-slate-200 text-slate-900 hover:bg-slate-100', badge: 'بایگانی' },
          ] as Array<{ href: string; title: string; desc?: string; tint: string; badge?: string; badgePulse?: boolean }>).map(t => (
            <QuickTile key={t.href} href={t.href} title={t.title} desc={t.desc} tint={t.tint} badge={t.badge} badgePulse={t.badgePulse} />
          )))}
        </div>
      </div>

      {/* کارت «کلاس‌های آنلاین و جلسات وبینار» حذف شد (بازخورد کاربر):
          دکمهٔ «کلاس آنلاین» در دسترسی سریع بالای صفحه همین مقصد را دارد؛
          پاراگراف فنی BigBlueButton هم که فقط برای کاربر لازم نبود، با همان کارت رفت. */}
      <MessengerOnboardBanner />

      {/* ─────────────────────────────────────────────────────────────
          بخش «دروس ثبت‌نام‌شدهٔ نیمسال + حذف اضطراری» به صفحهٔ انتخاب واحد
          (/student/enroll) منتقل شد تا صفحهٔ اول دانشجو شلوغ نشود.
          ───────────────────────────────────────────────────────────── */}

    </div>
  );
}
