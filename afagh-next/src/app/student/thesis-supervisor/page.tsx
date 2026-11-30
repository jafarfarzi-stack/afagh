import { requireRole, getStudentByUser } from '@/lib/auth';
import { getCurrentUniversity, isRealUniversityId } from '@/lib/university-scope';
import { getSelectedTerm } from '@/lib/term-scope';
import { getBool } from '@/lib/settings';
import { THESIS_SETTING_KEYS } from '@/lib/thesis/types';
import { listAvailableQuotas } from '@/lib/thesis/quota-engine';
import { listActiveAreasForQuota } from '@/lib/thesis/research-areas';
import { evaluateThesisEligibility, listStudentRequests } from '@/lib/thesis/request-engine';
import ThesisSupervisorClient from './ThesisSupervisorClient';
import { cancelSupervisorRequestAction, submitSupervisorRequestAction } from './actions';

export const dynamic = 'force-dynamic';

export default async function StudentThesisSupervisorPage() {
  const user = await requireRole(['STUDENT']);
  const me = await getStudentByUser(user.id);
  if (!me) return <div className="card p-6 text-center text-rose-700 font-bold">پروندهٔ دانشجویی یافت نشد.</div>;
  const uni = await getCurrentUniversity().catch(() => null);
  if (!uni || !isRealUniversityId(uni.id)) return <div className="card p-6 text-center text-rose-700 font-bold">دانشگاه فعال نامشخص است.</div>;
  const term = await getSelectedTerm(uni.id);
  if (!term?.id || !term.academicYear) return <div className="card p-6 text-center text-amber-700 font-bold">ترم انتخاب‌شده یا سال تحصیلی آن مشخص نیست.</div>;

  const quotaEnabled = await getBool(THESIS_SETTING_KEYS.quotaEnabled).catch(() => false);
  const areasEnabled = await getBool(THESIS_SETTING_KEYS.researchAreasEnabled).catch(() => true);
  const eligibility = await evaluateThesisEligibility({ studentId: me.id, termId: term.id });
  const requests = await listStudentRequests({ studentId: me.id, academicYear: term.academicYear });

  let supervisors: Array<{ id: number; supervisorName: string | null; majorName: string | null; remaining: number; areas: { id: number; title: string }[] }> = [];
  if (quotaEnabled && eligibility.ok && me.majorId) {
    const quotas = await listAvailableQuotas({ universityId: uni.id, academicYear: term.academicYear, majorId: me.majorId });
    supervisors = await Promise.all(quotas.map(async (q) => ({
      id: q.id,
      supervisorName: q.supervisorName,
      majorName: q.majorName,
      remaining: q.remaining,
      areas: areasEnabled ? (await listActiveAreasForQuota(q.id)).map((a) => ({ id: a.id, title: a.title })) : [],
    })));
  }

  return (
    <div className="space-y-4">
      <div className="card !p-4 bg-white border-slate-300 shadow-sm">
        <h1 className="text-base font-extrabold text-slate-900">🧑‍🏫 انتخاب استاد راهنما</h1>
        <p className="text-xs text-slate-500 mt-0.5">انتخاب استاد، حوزهٔ پژوهشی و ثبت درخواست اولیه — سال تحصیلی {term.academicYear}</p>
      </div>
      <ThesisSupervisorClient
        quotaEnabled={quotaEnabled}
        eligibility={eligibility}
        supervisors={supervisors}
        requests={requests}
        onSubmit={submitSupervisorRequestAction}
        onCancel={cancelSupervisorRequestAction}
      />
    </div>
  );
}
