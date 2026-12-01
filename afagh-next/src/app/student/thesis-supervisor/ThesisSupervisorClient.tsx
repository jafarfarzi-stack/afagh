'use client';

import { useMemo, useState, useTransition } from 'react';
import Button from '@/components/ui/Button';
import RequestArchiveTabs, { type RequestListView } from '@/components/RequestArchiveTabs';
import { THESIS_REQUEST_TERMINAL_STATUSES, splitActiveArchived } from '@/lib/request-status';
import { askConfirm, notify } from '@/lib/ui-feedback';

type Supervisor = { id: number; supervisorName: string | null; majorName: string | null; remaining: number; areas: { id: number; title: string }[] };
type RequestRow = { id: number; status: string; academicYear: number; titleFa: string | null; supervisorName: string | null; researchAreaTitle: string | null; createdAt: string | null; supervisorDecisionNote: string | null };
type Eligibility = { ok: boolean; mode: string; warning?: string; reason?: string };
type Res<T = unknown> = { ok: true } & T | { ok: false; error: string };

const STATUS: Record<string, string> = {
  SUBMITTED: 'در انتظار پاسخ استاد', SUPERVISOR_APPROVED: 'تأیید استاد', SUPERVISOR_REJECTED: 'ردشده توسط استاد',
  CONFIRMED: 'قطعی‌شده', CANCELLED: 'لغوشده', EXPIRED: 'منقضی', SUPERSEDED: 'جایگزین‌شده',
};

export default function ThesisSupervisorClient({ quotaEnabled, eligibility, supervisors, requests, basisYear, basis, allowOtherEntryYears, defaultBasisYear, onSubmit, onCancel }: {
  quotaEnabled: boolean;
  eligibility: Eligibility;
  supervisors: Supervisor[];
  requests: RequestRow[];
  basisYear: number;
  basis: 'ACADEMIC_YEAR' | 'STUDENT_ENTRY_YEAR';
  allowOtherEntryYears: boolean;
  defaultBasisYear: number;
  onSubmit: (input: { quotaId: number; requestedResearchAreaId?: number | null; titleFa: string; titleEn?: string; abstractText?: string; keywords?: string }) => Promise<Res<{ requestId: number }>>;
  onCancel: (input: { requestId: number }) => Promise<Res>;
}) {
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<number | ''>('');
  const [requestView, setRequestView] = useState<RequestListView>('active');
  const [areaId, setAreaId] = useState<number | ''>('');
  const [titleFa, setTitleFa] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [keywords, setKeywords] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const selectedSup = useMemo(() => supervisors.find((s) => s.id === selected) ?? null, [supervisors, selected]);

  const submit = () => start(async () => {
    if (!selected) return notify('یک استاد را انتخاب کنید.', 'error');
    if (titleFa.trim().length < 5) return notify('عنوان فارسی حداقل ۵ نویسه باشد.', 'error');
    const res = await onSubmit({
      quotaId: Number(selected),
      requestedResearchAreaId: areaId ? Number(areaId) : null,
      titleFa, titleEn: titleEn || undefined, abstractText: abstractText || undefined, keywords: keywords || undefined,
    });
    if (!res.ok) return notify(res.error, 'error');
    notify('درخواست ثبت شد و برای استاد ارسال شد.', 'success');
    window.location.reload();
  });

  const cancel = (r: RequestRow) => start(async () => {
    const ok = await askConfirm({ title: 'درخواست لغو شود؟ ظرفیت رزروشده آزاد می‌شود.' });
    if (!ok) return;
    const res = await onCancel({ requestId: r.id });
    if (!res.ok) return notify(res.error, 'error');
    notify('درخواست لغو شد.', 'success');
    window.location.reload();
  });

  const fmtDate = (v: string | null) => v ? new Date(v).toLocaleDateString('fa-IR') : '—';
  const canSubmit = quotaEnabled && eligibility.ok && !requests.some((r) => ['SUBMITTED', 'SUPERVISOR_APPROVED', 'CONFIRMED'].includes(r.status));

  /* درخواست‌های ردشده/لغوشده/منقضی از فهرست اصلی جدا می‌شوند. */
  const { active: activeRequests, archived: archivedRequests } = useMemo(
    () => splitActiveArchived(requests, (r) => r.status, THESIS_REQUEST_TERMINAL_STATUSES),
    [requests],
  );
  const visibleRequests = requestView === 'active' ? activeRequests : archivedRequests;

  const years = Array.from({ length: 6 }, (_, i) => defaultBasisYear - 2 + i);
  return (
    <div className="space-y-4">
      {allowOtherEntryYears && basis === 'STUDENT_ENTRY_YEAR' && (
        <div className="card p-3 flex items-center gap-3 text-sm">
          <span className="text-slate-600">سال مبنا (ورودی):</span>
          <select className="input !py-1 !px-2 w-36" value={basisYear} onChange={(e) => { window.location.href = `?year=${e.target.value}`; }}>
            {years.map((y) => <option key={y} value={y}>{`${y}-${y + 1}`}</option>)}
          </select>
          <span className="text-xs text-slate-500">ادمین اجازهٔ مشاهده/درخواست سهمیهٔ ورودی‌های دیگر را داده است.</span>
        </div>
      )}
      {!quotaEnabled && <div className="card p-4 bg-slate-50 text-slate-700 text-sm">جریان سهمیهٔ راهنمایی برای این دانشگاه هنوز فعال نشده است. در صورت نیاز با کارشناس آموزش تماس بگیرید.</div>}
      {eligibility.reason && <div className="card p-4 bg-rose-50 text-rose-800 border-rose-200 text-sm">{eligibility.reason}</div>}
      {eligibility.warning && <div className="card p-4 bg-amber-50 text-amber-800 border-amber-200 text-sm">{eligibility.warning}</div>}

      {canSubmit && (
        <div className="card p-4 space-y-4">
          <div className="font-bold text-sm">انتخاب استاد و ثبت درخواست</div>
          <div className="grid md:grid-cols-2 gap-3">
            {supervisors.map((s) => (
              <button key={s.id} type="button" onClick={() => { setSelected(s.id); setAreaId(''); }}
                className={`text-right border rounded-xl p-3 transition ${selected === s.id ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white'}`}>
                <div className="font-medium">{s.supervisorName ?? 'استاد'}</div>
                <div className="text-xs text-slate-500 mt-1">{s.majorName ?? ''} • ظرفیت باقی‌مانده: {s.remaining.toLocaleString('fa-IR')}</div>
                {s.areas.length > 0 && <div className="flex flex-wrap gap-1 mt-2">{s.areas.map((a) => <span key={a.id} className="text-2xs px-2 py-0.5 rounded bg-slate-100">{a.title}</span>)}</div>}
              </button>
            ))}
            {supervisors.length === 0 && <div className="text-sm text-slate-500">در حال حاضر استادی با ظرفیت آزاد برای رشتهٔ شما یافت نشد.</div>}
          </div>

          {selectedSup && (
            <div className="grid md:grid-cols-2 gap-3">
              {selectedSup.areas.length > 0 && (
                <label className="text-sm space-y-1 md:col-span-2">
                  <div className="text-slate-600">حوزهٔ پژوهشی (اختیاری)</div>
                  <select className="input w-full" value={areaId} onChange={(e) => setAreaId(Number(e.target.value) || '')}>
                    <option value="">بدون انتخاب حوزه</option>
                    {selectedSup.areas.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                  </select>
                </label>
              )}
              <label className="text-sm space-y-1 md:col-span-2">
                <div className="text-slate-600">عنوان فارسی پیشنهادی <span className="text-rose-600">*</span></div>
                <input className="input w-full" value={titleFa} onChange={(e) => setTitleFa(e.target.value)} maxLength={300} />
              </label>
              <label className="text-sm space-y-1">
                <div className="text-slate-600">عنوان انگلیسی (اختیاری)</div>
                <input className="input w-full" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} maxLength={300} dir="ltr" />
              </label>
              <label className="text-sm space-y-1">
                <div className="text-slate-600">کلیدواژه‌ها (اختیاری)</div>
                <input className="input w-full" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
              </label>
              <label className="text-sm space-y-1 md:col-span-2">
                <div className="text-slate-600">چکیدهٔ اولیه (اختیاری)</div>
                <textarea className="input w-full min-h-28" value={abstractText} onChange={(e) => setAbstractText(e.target.value)} maxLength={4000} />
              </label>
            </div>
          )}
          <Button onClick={submit} disabled={pending || !selected}>ثبت درخواست</Button>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <RequestArchiveTabs
            view={requestView}
            activeCount={activeRequests.length}
            archivedCount={archivedRequests.length}
            onChange={setRequestView}
            activeLabel="درخواست‌های فعال"
            archivedLabel="ردشده / لغوشده"
          />
          <span className="text-xs text-slate-500">
            {requestView === 'active'
              ? 'درخواست‌هایی که در جریان بررسی هستند.'
              : 'درخواست‌های پایانی‌یافته — فقط برای پیگیری و سابقه.'}
          </span>
        </div>
        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr><th className="p-3 text-right">استاد</th><th className="p-3 text-right">عنوان</th><th className="p-3">وضعیت</th><th className="p-3">تاریخ</th><th className="p-3">عملیات</th></tr>
            </thead>
            <tbody>
              {visibleRequests.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3">{r.supervisorName ?? '—'}{r.researchAreaTitle && <div className="text-xs text-slate-500">حوزه: {r.researchAreaTitle}</div>}</td>
                  <td className="p-3">{r.titleFa ?? '—'}{r.supervisorDecisionNote && <div className="text-xs text-amber-700 mt-1">یادداشت استاد: {r.supervisorDecisionNote}</div>}</td>
                  <td className="p-3 text-center"><span className="px-2 py-1 rounded bg-slate-100 text-xs">{STATUS[r.status] ?? r.status}</span></td>
                  <td className="p-3 text-center">{fmtDate(r.createdAt)}</td>
                  <td className="p-3 text-center">{requestView === 'active' && ['SUBMITTED', 'SUPERVISOR_APPROVED'].includes(r.status) && <Button size="sm" variant="danger" onClick={() => cancel(r)} disabled={pending}>لغو</Button>}</td>
                </tr>
              ))}
              {visibleRequests.length === 0 && (
                <tr><td colSpan={5} className="p-6 text-center text-slate-500">
                  {requestView === 'active' ? 'درخواست فعالی ثبت نشده است.' : 'درخواست ردشده/لغوشده‌ای ثبت نشده است.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
