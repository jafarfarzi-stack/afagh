'use server';

import { revalidatePath } from 'next/cache';
import { getStaffByUser, requireRole } from '@/lib/auth';
import { getCurrentUniversity, isRealUniversityId } from '@/lib/university-scope';
import { decideSupervisionRequest, listSupervisorInbox } from '@/lib/thesis/request-engine';

const PATH = '/professor/thesis-requests';
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : '???? ?????????' });

async function ctx() {
  const user = await requireRole(['PROFESSOR', 'DEP_HEAD', 'ADMIN']);
  const uni = await getCurrentUniversity().catch(() => null);
  if (!uni || !isRealUniversityId(uni.id)) throw new Error('??????? ???? ??????? ???.');
  const staff = await getStaffByUser(user.id);
  if (!staff) throw new Error('????? ?????/?????? ???? ??? ????? ???? ???.');
  return { user, uni, staff };
}

export async function loadInboxAction() {
  try {
    const { staff } = await ctx();
    const rows = await listSupervisorInbox({ supervisorStaffId: staff.id, statuses: ['SUBMITTED', 'SUPERVISOR_APPROVED', 'SUPERVISOR_REJECTED', 'CONFIRMED'] });
    return { ok: true as const, rows };
  } catch (e) { return fail(e); }
}

export async function decideSupervisorRequestAction(input: {
  requestId: number;
  decision: 'APPROVE' | 'REJECT';
  note?: string;
}) {
  try {
    const { user, uni, staff } = await ctx();
    const res = await decideSupervisionRequest({
      requestId: Number(input.requestId),
      universityId: uni.id,
      supervisorStaffId: staff.id,
      decision: input.decision,
      actorUserId: user.id,
      note: input.note,
    });
    if (res.ok) {
      revalidatePath(PATH);
      revalidatePath('/student/thesis-supervisor');
      revalidatePath('/admin/thesis-quotas');
    }
    return res;
  } catch (e) { return fail(e); }
}
