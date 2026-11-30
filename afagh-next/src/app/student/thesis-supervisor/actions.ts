'use server';

import { revalidatePath } from 'next/cache';
import { getStudentByUser, requireRole } from '@/lib/auth';
import { getSelectedTerm } from '@/lib/term-scope';
import { getCurrentUniversity, isRealUniversityId } from '@/lib/university-scope';
import { createSupervisionRequest, cancelSupervisionRequest, evaluateThesisEligibility } from '@/lib/thesis/request-engine';

const PATH = '/student/thesis-supervisor';
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : 'خطای نامشخص' });

async function ctx() {
  const user = await requireRole(['STUDENT']);
  const me = await getStudentByUser(user.id);
  if (!me) throw new Error('پروندهٔ دانشجویی یافت نشد.');
  const uni = await getCurrentUniversity().catch(() => null);
  if (!uni || !isRealUniversityId(uni.id)) throw new Error('دانشگاه فعال نامشخص است.');
  const term = await getSelectedTerm(uni.id);
  return { user, me, uni, term };
}

export async function submitSupervisorRequestAction(input: {
  quotaId: number; requestedResearchAreaId?: number | null;
  titleFa: string; titleEn?: string; abstractText?: string; keywords?: string;
}) {
  try {
    const { user, me, uni, term } = await ctx();
    if (!term?.id) return { ok: false as const, error: 'ترم انتخاب‌شده نامشخص است.' };
    const eligibility = await evaluateThesisEligibility({ studentId: me.id, termId: term.id });
    const res = await createSupervisionRequest({
      studentId: me.id,
      universityId: uni.id,
      quotaId: Number(input.quotaId),
      termId: term.id,
      requestedResearchAreaId: input.requestedResearchAreaId ?? null,
      titleFa: input.titleFa,
      titleEn: input.titleEn,
      abstractText: input.abstractText,
      keywords: input.keywords,
      actorUserId: user.id,
      eligibility,
    });
    if (res.ok) { revalidatePath(PATH); revalidatePath('/student/thesis-proposal'); }
    return res;
  } catch (e) { return fail(e); }
}

export async function cancelSupervisorRequestAction(input: { requestId: number }) {
  try {
    const { user, me, uni } = await ctx();
    const res = await cancelSupervisionRequest({
      requestId: Number(input.requestId),
      universityId: uni.id,
      studentId: me.id,
      actorUserId: user.id,
    });
    if (res.ok) revalidatePath(PATH);
    return res;
  } catch (e) { return fail(e); }
}
