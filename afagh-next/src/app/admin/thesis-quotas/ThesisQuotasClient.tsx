'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Button from '@/components/ui/Button';
import { askConfirm, notify } from '@/lib/ui-feedback';

type Quota = {
  id: number; academicYear: number; majorId: number; majorName: string | null;
  supervisorStaffId: number; supervisorName: string | null; proposedCapacity: number;
  approvedCapacity: number | null; reservedCount: number; confirmedCount: number;
  legacyConfirmedCount: number; remaining: number; used: number; status: string;
  isLegacy: boolean; reviewNote: string | null;
};
type RequestRow = {
  id: number; status: string; studentName: string; studentCode: string;
  majorName: string | null; supervisorName: string | null; titleFa: string | null;
  academicYear: number; createdAt: string | null;
};
type Board = {
  academicYear: number; role: string; defaultCapacity: number; requireApproval: boolean;
  majors: { id: number; name: string; departmentId: number | null }[];
  professors: { id: number; name: string; departmentId: number | null; staffCode: string; academicRank: string }[];
  quotas: Quota[]; requests: RequestRow[];
};
type ActionResult<T = unknown> = { ok: true } & T | { ok: false; error: string };

const STATUS: Record<string, string> = {
  DRAFT: 'پیش‌نویس', PROPOSED: 'در انتظار تأیید', APPROVED: 'تأییدشده', REJECTED: 'ردشده', SUSPENDED: 'تعلیق',
  SUBMITTED: 'در انتظار استاد', SUPERVISOR_APPROVED: 'تأیید استاد', SUPERVISOR_REJECTED: 'رد استاد',
  CONFIRMED: 'قطعی‌شده', CANCELLED: 'لغوشده', EXPIRED: 'منقضی', SUPERSEDED: 'جایگزین‌شده',
};

export default function ThesisQuotasClient({ initial, onPropose, onReview, onConfirmRequest, onRefresh }: {
  initial: Board;
  onPropose: (input: { majorId: number; supervisorStaffId: number; proposedCapacity: number; note?: string }) => Promise<ActionResult<{ quotaId: number }>>;
  onReview: (input: { quotaId: number; decision: 'APPROVE' | 'REJECT'; approvedCapacity?: number | null; note?: string }) => Promise<ActionResult<{ quotaId: number }>>;
  onConfirmRequest: (input: { requestId: number; note?: string }) => Promise<ActionResult>;
  onRefresh: () => Promise<ActionResult<{ board: Board }>>;
}) {
  const [board, setBoard] = useState(initial);
  const [tab, setTab] = useState<'quotas' | 'requests'>('quotas');
  const [pending, start] = useTransition();
  const [majorId, setMajorId] = useState<number | ''>(initial.majors[0]?.id ?? '');
  const [supervisorStaffId, setSupervisorStaffId] = useState<number | ''>(initial.professors[0]?.id ?? '');
  const [capacity, setCapacity] = useState(String(initial.defaultCapacity));
  const [note, setNote] = useState('');

  const canPropose = ['ADMIN', 'DEP_HEAD'].includes(board.role);
  const canReview = ['ADMIN', 'VICE_EDU'].includes(board.role);
  const canConfirm = ['ADMIN', 'EDU_EXPERT', 'VICE_EDU'].includes(board.role);

  const refresh = () => start(async () => {
    const res = await onRefresh();
    if (res.ok) setBoard(res.board); else notify(res.error, 'error');
  });

  const filteredProfs = useMemo(() => {
    const mid = Number(majorId);
    const depId = board.majors.find((m) => m.id === mid)?.departmentId;
    if (!depId) return board.professors;
    return board.professors.filter((p) => p.departmentId === depId);
  }, [board.majors, board.professors, majorId]);

  useEffect(() => {
    if (filteredProfs.length === 0) { if (supervisorStaffId !== '') setSupervisorStaffId(''); return; }
    if (!filteredProfs.some((p) => p.id === supervisorStaffId)) setSupervisorStaffId(filteredProfs[0].id);
  }, [filteredProfs, supervisorStaffId]);

  const submitPropose = () => start(async () => {
    if (!majorId || !supervisorStaffId) return notify('رشته و استاد را انتخاب کنید.', 'error');
    const cap = Number(capacity);
    if (!Number.isFinite(cap) || cap < 0) return notify('ظرفیت نامعتبر است.', 'error');
    const res = await onPropose({ majorId: Number(majorId), supervisorStaffId: Number(supervisorStaffId), proposedCapacity: cap, note: note || undefined });
    if (!res.ok) return notify(res.error, 'error');
    notify('سهمیه ثبت شد.', 'success');
    setNote('');
    refresh();
  });

  const review = (q: Quota, decision: 'APPROVE' | 'REJECT') => start(async () => {
    const label = decision === 'APPROVE' ? 'تأیید' : 'رد';
    const ok = await askConfirm({ title: `${label} سهمیهٔ ${q.supervisorName ?? ''} در ${q.majorName ?? ''}؟` });
    if (!ok) return;
    let approvedCapacity: number | null | undefined = undefined;
    if (decision === 'APPROVE') {
      const raw = window.prompt('ظرفیت تأییدشده (خالی = همان ظرفیت پیشنهادی):', String(q.proposedCapacity));
      if (raw === null) return;
      approvedCapacity = raw.trim() === '' ? q.proposedCapacity : Number(raw);
      if (!Number.isFinite(approvedCapacity) || approvedCapacity < 0) return notify('ظرفیت تأییدشده نامعتبر است.', 'error');
    }
    const res = await onReview({ quotaId: q.id, decision, approvedCapacity, note: note || undefined });
    if (!res.ok) return notify(res.error, 'error');
    notify(decision === 'APPROVE' ? 'سهمیه تأیید شد.' : 'سهمیه رد شد.', 'success');
    refresh();
  });

  const confirmReq = (r: RequestRow) => start(async () => {
    const ok = await askConfirm({ title: `نهایی‌سازی درخواست ${r.studentName} برای راهنمایی ${r.supervisorName ?? ''}؟` });
    if (!ok) return;
    const res = await onConfirmRequest({ requestId: r.id });
    if (!res.ok) return notify(res.error, 'error');
    notify('درخواست نهایی شد.', 'success');
    refresh();
  });

  const fmtDate = (v: string | null) => v ? new Date(v).toLocaleDateString('fa-IR') : '—';

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button variant={tab === 'quotas' ? 'primary' : 'secondary'} onClick={() => setTab('quotas')}>سهمیه‌ها ({board.quotas.length})</Button>
        <Button variant={tab === 'requests' ? 'primary' : 'secondary'} onClick={() => setTab('requests')}>درخواست‌ها ({board.requests.length})</Button>
        <Button variant="secondary" onClick={refresh} disabled={pending}>بازخوانی</Button>
      </div>

      {tab === 'quotas' && (
        <>
          {canPropose && (
            <div className="card p-4 space-y-3">
              <div className="font-bold text-sm">ثبت/به‌روزرسانی پیشنهاد سهمیه</div>
              <div className="grid md:grid-cols-4 gap-3">
                <label className="text-sm space-y-1">
                  <div className="text-slate-600">رشته</div>
                  <select className="input w-full" value={majorId} onChange={(e) => {
                    const next = Number(e.target.value) || '';
                    setMajorId(next);
                    const depId = board.majors.find((m) => m.id === next)?.departmentId;
                    const nextProfs = depId ? board.professors.filter((p) => p.departmentId === depId) : board.professors;
                    if (!nextProfs.some((p) => p.id === supervisorStaffId)) setSupervisorStaffId(nextProfs[0]?.id ?? '');
                  }}>
                    <option value="">انتخاب...</option>
                    {board.majors.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
                <label className="text-sm space-y-1">
                  <div className="text-slate-600">استاد</div>
                  <select className="input w-full" value={supervisorStaffId} onChange={(e) => setSupervisorStaffId(Number(e.target.value) || '')}>
                    <option value="">{filteredProfs.length ? 'انتخاب...' : 'استاد فعالی در این گروه یافت نشد'}</option>
                    {filteredProfs.map((p) => {
                      const meta = [p.staffCode, p.academicRank].filter(Boolean).join(' • ');
                      return <option key={p.id} value={p.id}>{p.name}{meta ? ` — ${meta}` : ''}</option>;
                    })}
                  </select>
                </label>
                <label className="text-sm space-y-1">
                  <div className="text-slate-600">ظرفیت پیشنهادی</div>
                  <input className="input w-full" type="number" min={0} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
                </label>
                <label className="text-sm space-y-1">
                  <div className="text-slate-600">یادداشت</div>
                  <input className="input w-full" value={note} onChange={(e) => setNote(e.target.value)} placeholder="اختیاری" />
                </label>
              </div>
              <div className="text-xs text-slate-500">
                {board.requireApproval ? 'پس از ثبت، سهمیه برای تأیید معاون آموزش ارسال می‌شود.' : 'سهمیه بلافاصله تأییدشده ثبت می‌شود.'}
              </div>
              <Button onClick={submitPropose} disabled={pending}>ثبت پیشنهاد</Button>
            </div>
          )}

          <div className="card p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3 text-right">استاد</th><th className="p-3 text-right">رشته</th>
                  <th className="p-3">پیشنهادی</th><th className="p-3">تأییدشده</th>
                  <th className="p-3">مصرف</th><th className="p-3">باقی‌مانده</th>
                  <th className="p-3">وضعیت</th><th className="p-3">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {board.quotas.map((q) => (
                  <tr key={q.id} className="border-t">
                    <td className="p-3">{q.supervisorName ?? '—'}{q.isLegacy && <span className="mr-2 text-xs text-amber-600">(قدیمی)</span>}</td>
                    <td className="p-3">{q.majorName ?? '—'}</td>
                    <td className="p-3 text-center">{q.proposedCapacity.toLocaleString('fa-IR')}</td>
                    <td className="p-3 text-center">{q.approvedCapacity?.toLocaleString('fa-IR') ?? '—'}</td>
                    <td className="p-3 text-center">{q.used.toLocaleString('fa-IR')}</td>
                    <td className="p-3 text-center">{q.approvedCapacity === null ? '—' : q.remaining.toLocaleString('fa-IR')}</td>
                    <td className="p-3 text-center"><span className="px-2 py-1 rounded bg-slate-100 text-xs">{STATUS[q.status] ?? q.status}</span></td>
                    <td className="p-3 text-center">
                      {canReview && q.status === 'PROPOSED' && (
                        <div className="flex gap-2 justify-center">
                          <Button size="sm" onClick={() => review(q, 'APPROVE')} disabled={pending}>تأیید</Button>
                          <Button size="sm" variant="danger" onClick={() => review(q, 'REJECT')} disabled={pending}>رد</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {board.quotas.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-slate-500">سهمیه‌ای ثبت نشده است.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'requests' && (
        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-3 text-right">دانشجو</th><th className="p-3 text-right">استاد</th>
                <th className="p-3 text-right">عنوان</th><th className="p-3">وضعیت</th>
                <th className="p-3">تاریخ</th><th className="p-3">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {board.requests.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3">
                    <div className="font-medium">{r.studentName}</div>
                    <div className="text-xs text-slate-500">{r.studentCode} {r.majorName ? `• ${r.majorName}` : ''}</div>
                  </td>
                  <td className="p-3">{r.supervisorName ?? '—'}</td>
                  <td className="p-3">{r.titleFa ?? '—'}</td>
                  <td className="p-3 text-center"><span className="px-2 py-1 rounded bg-slate-100 text-xs">{STATUS[r.status] ?? r.status}</span></td>
                  <td className="p-3 text-center">{fmtDate(r.createdAt)}</td>
                  <td className="p-3 text-center">
                    {canConfirm && r.status === 'SUPERVISOR_APPROVED' && (
                      <Button size="sm" onClick={() => confirmReq(r)} disabled={pending}>نهایی‌سازی</Button>
                    )}
                  </td>
                </tr>
              ))}
              {board.requests.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-500">درخواستی ثبت نشده است.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
