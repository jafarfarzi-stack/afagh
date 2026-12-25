import { redirect } from 'next/navigation';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { db } from '@/db';
import { courses, departments, question_bank_items, question_bank_options } from '@/db/schema';
import { getStaffByUser, requireRole } from '@/lib/auth';
import { ALLOWED, isPrivileged } from '@/lib/online-exam-access';
import { getCurrentUniversity } from '@/lib/university-scope';
import QuestionBankClient from './QuestionBankClient';

export const dynamic = 'force-dynamic';

export default async function QuestionBankPage() {
  const user = await requireRole(ALLOWED);
  // 🔒 سیاست امنیتی سؤال‌ها: هر استاد فقط سؤال‌های خودش را می‌بیند و مدیر/کارشناس
  // متن سؤال‌های اساتید را به هیچ شکلی نمی‌بیند — بانک سؤالات فقط ابزار استاد است.
  if (isPrivileged(user)) {
    redirect('/admin?error=' + encodeURIComponent('مدیریت بانک سؤالات فقط برای استاد در دسترس است (سیاست امنیتی سؤال‌ها).'));
  }
  const staff = await getStaffByUser(user.id);
  if (!staff) redirect('/professor?error=' + encodeURIComponent('پروندهٔ استاد پیدا نشد.'));
  const uni = await getCurrentUniversity().catch(() => null);
  const universityId = uni?.id ?? null;

  const items = await db
    .select()
    .from(question_bank_items)
    .where(and(
      eq(question_bank_items.ownerStaffId, staff.id),
      universityId ? or(eq(question_bank_items.universityId, universityId), isNull(question_bank_items.universityId)) : undefined,
    ))
    .orderBy(desc(question_bank_items.id))
    .limit(1000);

  const ids = items.map(i => i.id);
  const options = ids.length
    ? await db
      .select()
      .from(question_bank_options)
      .where(inArray(question_bank_options.questionId, ids))
      .orderBy(asc(question_bank_options.questionId), asc(question_bank_options.order))
    : [];

  const courseRows = await db
    .select({ id: courses.id, code: courses.code, title: courses.title, groupCode: departments.departmentCode })
    .from(courses)
    .leftJoin(departments, eq(departments.id, courses.departmentId))
    .where(universityId ? or(eq(courses.universityId, universityId), isNull(courses.universityId)) : undefined)
    .orderBy(asc(courses.title));

  const optionsByQuestion = new Map<number, typeof options>();
  for (const o of options) {
    const list = optionsByQuestion.get(o.questionId) ?? [];
    list.push(o);
    optionsByQuestion.set(o.questionId, list);
  }

  return (
    <QuestionBankClient
      courses={courseRows}
      items={items.map(i => ({
        id: i.id,
        type: i.type,
        stem: i.stem,
        courseId: i.courseId,
        score: Number(i.defaultScore ?? 0),
        negativeScore: Number(i.negativeScore ?? 0),
        difficulty: i.difficulty,
        topicTags: i.topicTags,
        explanation: i.explanation,
        status: i.status,
        usageCount: i.usageCount ?? 0,
        updatedAt: i.updatedAt ? i.updatedAt.toISOString() : null,
        answerKey: i.answerKeyJson as unknown,
        options: (optionsByQuestion.get(i.id) ?? []).map(o => ({
          label: o.label ?? '',
          body: o.body,
          isCorrect: o.isCorrect === 1,
          matchKey: o.matchKey,
        })),
      }))}
    />
  );
}
