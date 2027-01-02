import { redirect } from 'next/navigation';
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { course_offerings, courses, departments, question_banks, question_bank_items, question_bank_options } from '@/db/schema';
import { getStaffByUser, requireRole } from '@/lib/auth';
import { ALLOWED, isPrivileged } from '@/lib/online-exam-access';
import { getCurrentUniversity } from '@/lib/university-scope';
import QuestionBankClient from './QuestionBankClient';

export const dynamic = 'force-dynamic';

type Search = Record<string, string | string[] | undefined>;

export default async function QuestionBankPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireRole(ALLOWED);
  // سیاست امنیتی سؤال‌ها: فقط استاد سؤال‌های خودش را می‌بیند و مدیریت/کارشناس
  // مرکز سؤال‌های استاد را نمی‌بیند — بارِک سؤال‌ها فقط برای استاد است.
  if (isPrivileged(user)) {
    redirect('/admin?error=' + encodeURIComponent('مدیریتی/بارک سؤال‌ها فقط برای استاد در دسترس است (سیاست امنیتی سؤال‌ها).'));
  }
  const staff = await getStaffByUser(user.id);
  if (!staff) redirect('/admin?error=' + encodeURIComponent('پروندۀ استاد پیدا نشد.'));
  const uni = await getCurrentUniversity().catch(() => null);
  const universityId = uni?.id ?? null;

  const sp = await searchParams;
  const pick = (k: string) => {
    const v = sp[k];
    return typeof v === 'string' ? v.trim() : '';
  };
  const q = pick('q');
  const typeFilter = pick('type');
  const courseFilter = pick('course');
  const bankFilter = pick('bank');
  const statusFilter = pick('status');
  const difficultyFilter = pick('difficulty');
  const topicFilter = pick('topic');

  const uniScope = universityId
    ? or(eq(question_bank_items.universityId, universityId), isNull(question_bank_items.universityId))
    : undefined;

  // 🔒 ایزوله‌سازی مالکیت: استاد فقط سؤال‌های خودش را می‌بیند.
  const ownerScope = and(eq(question_bank_items.ownerStaffId, staff.id), uniScope);

  const conds = [ownerScope];
  if (q) conds.push(or(ilike(question_bank_items.stem, `%${q}%`), ilike(question_bank_items.topicTags, `%${q}%`)));
  if (typeFilter) conds.push(eq(question_bank_items.type, typeFilter));
  if (courseFilter === 'general') conds.push(isNull(question_bank_items.courseId));
  else if (courseFilter) conds.push(eq(question_bank_items.courseId, Number(courseFilter) || -1));
  if (bankFilter === 'none') conds.push(isNull(question_bank_items.bankId));
  else if (bankFilter) conds.push(eq(question_bank_items.bankId, Number(bankFilter) || -1));
  if (statusFilter) conds.push(eq(question_bank_items.status, statusFilter));
  if (difficultyFilter) {
    const d = Number(difficultyFilter);
    if (d >= 1 && d <= 5) conds.push(eq(question_bank_items.difficulty, d));
  }
  if (topicFilter) conds.push(ilike(question_bank_items.topicTags, `%${topicFilter}%`));

  const where = and(...conds);

  const items = await db
    .select({
      id: question_bank_items.id,
      type: question_bank_items.type,
      stem: question_bank_items.stem,
      courseId: question_bank_items.courseId,
      bankId: question_bank_items.bankId,
      score: question_bank_items.defaultScore,
      negativeScore: question_bank_items.negativeScore,
      difficulty: question_bank_items.difficulty,
      topicTags: question_bank_items.topicTags,
      explanation: question_bank_items.explanation,
      status: question_bank_items.status,
      usageCount: question_bank_items.usageCount,
      updatedAt: question_bank_items.updatedAt,
      answerKey: question_bank_items.answerKeyJson,
      mediaJson: question_bank_items.mediaJson,
    })
    .from(question_bank_items)
    .where(where)
    .orderBy(desc(question_bank_items.updatedAt), desc(question_bank_items.id))
    .limit(500);

  const ids = items.map(i => i.id);
  const options = ids.length
    ? await db
      .select({
        id: question_bank_options.id,
        questionId: question_bank_options.questionId,
        order: question_bank_options.order,
        label: question_bank_options.label,
        body: question_bank_options.body,
        isCorrect: question_bank_options.isCorrect,
        matchKey: question_bank_options.matchKey,
      })
      .from(question_bank_options)
      .where(inArray(question_bank_options.questionId, ids))
      .orderBy(asc(question_bank_options.questionId), asc(question_bank_options.order))
    : [];

  const optionsByQ = new Map<number, typeof options>();
  for (const o of options) {
    const arr = optionsByQ.get(o.questionId) ?? [];
    arr.push(o);
    optionsByQ.set(o.questionId, arr);
  }

  const bankRows = await db
    .select({
      id: question_banks.id,
      name: question_banks.name,
      courseId: question_banks.courseId,
      description: question_banks.description,
      isActive: question_banks.isActive,
      courseTitle: courses.title,
      courseCode: courses.code,
    })
    .from(question_banks)
    .leftJoin(courses, eq(courses.id, question_banks.courseId))
    .where(and(
      eq(question_banks.ownerStaffId, staff?.id ?? -1),
      universityId ? or(eq(question_banks.universityId, universityId), isNull(question_banks.universityId)) : undefined,
      eq(question_banks.isActive, 1),
    ))
    .orderBy(desc(question_banks.updatedAt), desc(question_banks.id));

  // شمارش سؤال هر بانک (همهٔ سؤال‌های استاد، نه فقط فیلترشده)
  const bankCounts = await db
    .select({ bankId: question_bank_items.bankId, count: sql<number>`count(*)::int` })
    .from(question_bank_items)
    .where(and(ownerScope, sql`${question_bank_items.bankId} is not null`))
    .groupBy(question_bank_items.bankId);
  const countByBank = new Map(bankCounts.map(r => [r.bankId as number, Number(r.count ?? 0)]));

  const ownedCourseIds = staff
    ? await db
      .select({ id: course_offerings.courseId })
      .from(course_offerings)
      .where(and(
        eq(course_offerings.professorId, staff.id),
        universityId ? or(eq(course_offerings.universityId, universityId), isNull(course_offerings.universityId)) : undefined,
      ))
      .groupBy(course_offerings.courseId)
    : [];
  const ownedIds = ownedCourseIds.map(c => c.id).filter((x): x is number => x != null);

  const baseCourseConds = [universityId ? or(eq(courses.universityId, universityId), isNull(courses.universityId)) : undefined];
  const courseList = ownedIds.length
    ? await db
      .select({ id: courses.id, code: courses.code, title: courses.title, departmentName: departments.name, groupCode: departments.departmentCode })
      .from(courses)
      .leftJoin(departments, eq(departments.id, courses.departmentId))
      .where(and(...baseCourseConds, inArray(courses.id, ownedIds)))
      .orderBy(asc(courses.title))
    : [];
  const allCourseList = !ownedIds.length
    ? await db
      .select({ id: courses.id, code: courses.code, title: courses.title, departmentName: departments.name, groupCode: departments.departmentCode })
      .from(courses)
      .leftJoin(departments, eq(departments.id, courses.departmentId))
      .where(and(...baseCourseConds))
      .orderBy(asc(courses.title))
      .limit(500)
    : [];

  const statsRows = await db
    .select({ status: question_bank_items.status, count: sql<number>`count(*)::int` })
    .from(question_bank_items)
    .where(ownerScope)
    .groupBy(question_bank_items.status);
  const stats = { total: 0, approved: 0, draft: 0, retired: 0 };
  for (const r of statsRows) {
    const c = Number(r.count ?? 0);
    stats.total += c;
    if (r.status === 'APPROVED') stats.approved = c;
    else if (r.status === 'DRAFT') stats.draft = c;
    else if (r.status === 'RETIRED') stats.retired = c;
  }

  return (
    <main className="min-w-0 flex-1 p-4 md:p-6" dir="rtl">
      <QuestionBankClient
        items={items.map(it => ({
          ...it,
          score: Number(it.score),
          negativeScore: Number(it.negativeScore ?? 0),
          updatedAt: it.updatedAt ? it.updatedAt.toISOString() : null,
          options: (optionsByQ.get(it.id) ?? []).map(o => ({
            label: o.label ?? '',
            body: o.body,
            isCorrect: o.isCorrect === 1,
            matchKey: o.matchKey,
          })),
        }))}
        banks={bankRows.map(b => ({
          id: b.id,
          name: b.name,
          courseId: b.courseId,
          courseTitle: b.courseTitle ?? null,
          courseCode: b.courseCode ?? null,
          description: b.description,
          questionCount: countByBank.get(b.id) ?? 0,
        }))}
        courses={courseList.map(c => ({ id: c.id, code: c.code, title: c.title }))}
        allCourses={allCourseList.map(c => ({ id: c.id, code: c.code, title: c.title }))}
        stats={stats}
        filteredTotal={items.length}
        initialFilters={{ q, type: typeFilter, course: courseFilter, bank: bankFilter, status: statusFilter, difficulty: difficultyFilter, topic: topicFilter }}
      />
    </main>
  );
}
