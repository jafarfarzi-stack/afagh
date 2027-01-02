'use client';

import { ENROLLED_STATUS_LABEL, faNum, type EnrolledItem } from './enroll-model';

/** فهرست دروس ثبت قطعی‌شدهٔ همین نیمسال (خارج از سبدِ موقت). */
export default function EnrolledCourses({ enrolled }: { enrolled: EnrolledItem[] }) {
  return (
        <div className="card !p-4 bg-white border border-slate-200 shadow-sm rounded-2xl space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h2 className="font-extrabold text-sm text-slate-900"><span aria-hidden="true">📚</span> دروس ثبت‌شدهٔ این نیمسال</h2>
            <span className="text-2xs font-bold text-slate-500">
              {faNum(enrolled.length)} درس ·{' '}
              {faNum(enrolled.reduce((sum, e) => sum + e.units, 0))} واحد
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {enrolled.map(e => (
              <li key={e.enrollmentId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-3xs text-slate-500" dir="ltr">{e.code}</span>
                  <span className="font-extrabold text-slate-900">{e.title}</span>
                  <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-3xs font-bold text-indigo-800">
                    گروه {faNum(e.group)}
                  </span>
                  <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-3xs font-bold text-emerald-800">
                    {faNum(e.units)} واحد
                  </span>
                  {e.professor && (
                    <span className="text-3xs text-slate-500">استاد: {e.professor}</span>
                  )}
                </div>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-3xs font-bold text-emerald-800">
                  {ENROLLED_STATUS_LABEL[e.status] ?? e.status}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-3xs text-slate-400">
            این دروس ثبت قطعی شده‌اند و در سبدِ موقت قابل ویرایش نیستند.
          </p>
        </div>
  );
}
