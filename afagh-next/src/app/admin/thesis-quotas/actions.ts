'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { departments, majors, staff, users } from '@/db/schema';
import { getStaffByUser, requireRole } from '@/lib/auth';
import { getBool, getNumber } from '@/lib/settings';
import { getSelectedTerm } from '@/lib/term-scope';
import { THESIS_SETTING_KEYS } from '@/lib/thesis/types';
import { listAdminRequests, confirmSupervisionRequest } from '@/lib/thesis/request-engine';
import { listQuotas, proposeQuota, reviewQuota } from '@/lib/thesis/quota-engine';
import { getCurrentUniversity, isRealUniversityId } from '@/lib/university-scope';

const PATH = '/admin/thesis-quotas';
const ROLES = ['ADMIN', 'DEP_HEAD', 'VICE_EDU', 'EDU_EXPERT'];
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : 'خطای نامشخص' });

async function uni() {
  const u = await getCurrentUniversity().catch(() => null);
  if (!u || !isRealUniversityId(u.id)) throw new Error('دانشگاه فعال نامشخص است.');
  return u;
}

async function scope() {
  const user = await requireRole(ROLES);
  const u = await uni();
  const term = await getSelectedTerm(u.id);
  if (!term?.academicYear) throw new Error('سال تحصیلی ترم انتخاب‌شده مشخص نیست.');
  const me = await getStaffByUser(user.id).catch(() => null);
  return { user, u, term, academicYear: term.academicYear, me };
}

export async function proposeQuotaAction(input: {
  majorId: number; supervisorStaffId: number; proposedCapacity: number; note?: string;
}) {
  try {
    const { user, u, academicYear } = await scope();
    if (!user.roles.some((r) => ['ADMIN', 'DEP_HEAD'].includes(r))) return { ok: false as const, error: 'فقط مدیر گروه یا مدیر سامانه می‌تواند سهمیه پیشنهاد دهد.' };
    const requireApproval = await getBool(THESIS_SETTING_KEYS.quotaRequireApproval).catch(() => true);
    const res = await proposeQuota({
      universityId: u.id,
      academicYear,
      majorId: Number(input.majorId),
      supervisorStaffId: Number(input.supervisorStaffId),
      proposedCapacity: Number(input.proposedCapacity),
      requireApproval,
      actorUserId: user.id,
      note: input.note,
    });
    if (res.ok) revalidatePath(PATH);
    return res;
  } catch (e) { return fail(e); }
}

export async function reviewQuotaAction(input: {
  quotaId: number; decision: 'APPROVE' | 'REJECT'; approvedCapacity?: number | null; note?: string;
}) {
  try {
    const { user, u } = await scope();
    if (!user.roles.some((r) => ['ADMIN', 'VICE_EDU'].includes(r))) return { ok: false as const, error: 'فقط معاون آموزش یا مدیر سامانه می‌تواند سهمیه را بررسی کند.' };
    const res = await reviewQuota({
      quotaId: Number(input.quotaId),
      universityId: u.id,
      decision: input.decision,
      approvedCapacity: input.approvedCapacity ?? null,
      actorUserId: user.id,
      note: input.note,
    });
    if (res.ok) revalidatePath(PATH);
    return res;
  } catch (e) { return fail(e); }
}

export async function confirmRequestAction(input: { requestId: number; note?: string }) {
  try {
    const { user, u } = await scope();
    if (!user.roles.some((r) => ['ADMIN', 'EDU_EXPERT', 'VICE_EDU'].includes(r))) return { ok: false as const, error: 'فقط کارشناس/معاون آموزش می‌تواند درخواست را نهایی کند.' };
    const res = await confirmSupervisionRequest({
      requestId: Number(input.requestId),
      universityId: u.id,
      actorUserId: user.id,
      note: input.note,
    });
    if (res.ok) revalidatePath(PATH);
    return res;
  } catch (e) { return fail(e); }
}

export async function loadBoardAction() {
  try {
    const { user, u, academicYear, me } = await scope();
    const role = ['ADMIN','VICE_EDU','DEP_HEAD','EDU_EXPERT'].find((r) => user.roles.includes(r)) ?? user.roles[0] ?? '';
    const isDepHead = role === 'DEP_HEAD';
    const depId = isDepHead ? me?.departmentId ?? null : null;

    const majorRows = await db.select({ id: majors.id, name: majors.name, departmentId: majors.departmentId })
      .from(majors)
      .where(and(eq(majors.universityId, u.id), ...(depId ? [eq(majors.departmentId, depId)] : [])));

    const staffRows = await db.select({
      id: staff.id,
      firstName: users.firstName,
      lastName: users.lastName,
      departmentId: staff.departmentId,
      staffCode: staff.staffCode,
      academicRank: staff.academicRank,
      isActive: staff.isActive,
    }).from(staff)
      .innerJoin(users, eq(users.id, staff.userId))
      .where(and(
        eq(staff.universityId, u.id),
        eq(staff.isActive, 1),
        ...(depId ? [eq(staff.departmentId, depId)] : []),
      ));

    const quotas = await listQuotas({ universityId: u.id, academicYear });
    const requests = await listAdminRequests({ universityId: u.id });
    const defaultCapacity = await getNumber(THESIS_SETTING_KEYS.defaultCapacity, 5).catch(() => 5);
    const requireApproval = await getBool(THESIS_SETTING_KEYS.quotaRequireApproval).catch(() => true);

    return {
      ok: true as const,
      board: {
        academicYear,
        role,
        defaultCapacity,
        requireApproval,
        majors: majorRows.map((m) => ({ id: m.id, name: m.name, departmentId: m.departmentId })),
        professors: staffRows.map((s) => ({
          id: s.id,
          name: `${s.firstName} ${s.lastName}`.trim(),
          departmentId: s.departmentId,
          staffCode: s.staffCode ?? '',
          academicRank: s.academicRank ?? '',
        })),
        quotas,
        requests,
      },
    };
  } catch (e) { return fail(e); }
}
