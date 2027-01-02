'use client';

// ════════════════════════════════════════════════════════════════════════
//  تب ۳ پذیرش — ثبت‌نام دستی، انتقالی و اتباع خارجی
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AdmissionsClient؛ رفتار/مارک‌آپ ثابت)
// ════════════════════════════════════════════════════════════════════════
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { DegreeLevelOption, MajorOption } from './types';

export interface ManualAdmissionForm {
  nationalCode: string;
  firstName: string;
  lastName: string;
  mobile: string;
  majorId: number;
  degreeLevelId: number;
  admissionType: 'NORMAL' | 'TRANSFER' | 'INTERNATIONAL' | 'FREE_COURSE';
  quotaType: string;
}

interface Props {
  form: ManualAdmissionForm;
  setForm: Dispatch<SetStateAction<ManualAdmissionForm>>;
  majors: MajorOption[];
  degreeLevels: DegreeLevelOption[];
  submitting: boolean;
  onSubmit: (e: FormEvent) => void;
}

export default function ManualAdmissionTab({
  form,
  setForm,
  majors,
  degreeLevels,
  submitting,
  onSubmit,
}: Props) {
  return (
    <div className="card p-6 bg-white border border-slate-200 rounded-2xl space-y-6 shadow-sm">
      <div className="border-b pb-4">
        <h2 className="text-base font-black text-slate-900">
          <span aria-hidden="true">➕</span> درگاه ثبت‌نام دستی، انتقالی و اتباع خارجی (Manual &amp; Alternative Admissions)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ثبت مستقیم پرونده دانشجویی بدون نیاز به فایل سازمان سنجش با حفظ یکپارچگی هویتی (پلی‌مورفیسم)
        </p>
      </div>

      <form onSubmit={onSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">کد ملی / شناسه فراگیر اتباع: *</label>
          <input
            type="text"
            required
            value={form.nationalCode}
            onChange={e => setForm({ ...form, nationalCode: e.target.value })}
            className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 font-mono"
            placeholder="۱۰۱۰۱۰۱۰۱۰"
            dir="ltr"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">نام: *</label>
          <input
            type="text"
            required
            value={form.firstName}
            onChange={e => setForm({ ...form, firstName: e.target.value })}
            className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50"
            placeholder="احسان"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">نام خانوادگی: *</label>
          <input
            type="text"
            required
            value={form.lastName}
            onChange={e => setForm({ ...form, lastName: e.target.value })}
            className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50"
            placeholder="صادقی"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">شماره همراه: *</label>
          <input
            type="text"
            required
            value={form.mobile}
            onChange={e => setForm({ ...form, mobile: e.target.value })}
            className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 font-mono"
            placeholder="09123456789"
            dir="ltr"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">رشته تحصیلی: *</label>
          <select
            value={form.majorId}
            onChange={e => {
              const majorId = Number(e.target.value);
              const major = majors.find(m => m.id === majorId);
              setForm({ ...form, majorId, degreeLevelId: major?.degreeLevelId ?? form.degreeLevelId });
            }}
            className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50"
          >
            {majors.map(m => (
              <option key={m.id} value={m.id}>
                {m.name} (کد: {m.majorCode})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-bold text-slate-700">مقطع تحصیلی: *</label>
          <select
            value={form.degreeLevelId}
            onChange={e => setForm({ ...form, degreeLevelId: Number(e.target.value) })}
            className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50"
          >
            {degreeLevels.map(dl => (
              <option key={dl.id} value={dl.id}>
                {dl.title}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3 pt-3 border-t flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow transition disabled:opacity-50"
          >
            {submitting ? 'در حال ثبت...' : <><span aria-hidden="true">{"🚀"}</span>{" ثبت قطعی و ایجاد حساب یکپارچه"}</>}
          </button>
        </div>
      </form>
    </div>
  );
}
