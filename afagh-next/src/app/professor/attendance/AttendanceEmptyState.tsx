'use client';

import { faNum, type AttendanceCourseOffering } from './roster';

/** حالت خالی حضوروغیاب استاد: بدون درس، بدون جلسه، یا نیاز به تولید جلسات از برنامهٔ هفتگی. */
export default function AttendanceEmptyState({
  offerings, emptyOffering, profDisplayName, demo, linkedOfferingNotice,
  selectedOfferingId, onSelectOffering,
  generatingSessions, generateResult, generateConflicts, onGenerateSessions,
}: {
  offerings: AttendanceCourseOffering[];
  emptyOffering: AttendanceCourseOffering | null | undefined;
  profDisplayName: string;
  demo: boolean;
  linkedOfferingNotice: { offeringId: number; title: string; termTitle: string; selectedTermTitle: string } | null;
  selectedOfferingId: number;
  onSelectOffering: (offeringId: number) => void;
  generatingSessions: boolean;
  generateResult: string | null;
  generateConflicts: { message: string }[];
  onGenerateSessions: () => void;
}) {
  const showLinkedNotice = !!linkedOfferingNotice && emptyOffering?.id === linkedOfferingNotice.offeringId;
  return (
    <div className="space-y-5" dir="rtl">
      {showLinkedNotice && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold leading-6">
          این درس ({linkedOfferingNotice.title}) مربوط به {linkedOfferingNotice.termTitle} است و فیلتر نیمسال روی {linkedOfferingNotice.selectedTermTitle} قرار دارد؛ انتخاب شما حفظ شده است.
        </div>
      )}
      <div className="card p-8 text-center space-y-3">
        <div className="text-4xl"><span aria-hidden="true">📋</span></div>
        <h2 className="text-lg font-bold">درسی برای حضوروغیاب یافت نشد</h2>
        {offerings.length === 0 ? (
          <p className="text-sm text-gray-400 leading-7">
            {`جناب ${profDisplayName}، در نیمسال جاری هیچ درسی به شما تخصیص نیافته است. پس از تخصیص درس توسط مدیر گروه، کارتابل حضوروغیاب همین‌جا فعال می‌شود.`}
          </p>
        ) : emptyOffering ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-extrabold text-slate-900 text-sm">
                {emptyOffering.title} (گروه {faNum(emptyOffering.groupNumber)} — کد {emptyOffering.code})
              </div>
              <div className="text-xs text-slate-600 font-bold">
                {emptyOffering.scheduleTime}
                {emptyOffering.roomName ? ` · 🏛️ ${emptyOffering.roomName}` : ''}
              </div>
              {offerings.length > 1 && (
                <select
                  value={selectedOfferingId}
                  onChange={e => onSelectOffering(Number(e.target.value))}
                  className="mt-2 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                >
                  {offerings.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.title} (گروه {faNum(o.groupNumber)} — کد {o.code})
                    </option>
                  ))}
                </select>
              )}
            </div>
            {!demo && emptyOffering.sessions.length === 0 && !emptyOffering.hasSchedules && (
              <p className="text-sm text-gray-400 leading-7">
                برای این درس هنوز هیچ زمان‌بندی هفتگی ثبت نشده است؛ جلسات فقط از روی برنامهٔ هفتگی ساخته می‌شوند. برای تعیین برنامهٔ هفتگی با ادارهٔ آموزش هماهنگ کنید.
              </p>
            )}
            {!demo && emptyOffering.sessions.length === 0 && emptyOffering.hasSchedules && !emptyOffering.canGenerate && (
              <p className="text-sm text-gray-400 leading-7">
                برای این درس زمان‌بندی ثبت شده اما جلسهٔ هفتگی قابل تولیدی ندارد؛ لطفاً با ادارهٔ آموزش هماهنگ کنید تا برنامهٔ هفتگی (CLASS) کامل شود.
              </p>
            )}
            {!demo && emptyOffering.sessions.length === 0 && emptyOffering.canGenerate && (
              <div className="space-y-3">
                <p className="text-sm text-gray-400 leading-7">
                  برای این درس زمان‌بندی هفتگی ثبت شده ولی جلساتش هنوز ساخته نشده است. با دکمهٔ زیر جلسات این درس را از روی برنامهٔ هفتگی تولید کنید.
                </p>
                <button
                  onClick={onGenerateSessions}
                  disabled={generatingSessions}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-extrabold text-xs shadow transition"
                >
                  {generatingSessions ? 'در حال تولید جلسات…' : 'تولید جلسات این درس'}
                </button>
                {generateResult && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold leading-6">
                    {generateResult}
                  </div>
                )}
                {generateConflicts.length > 0 && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold leading-6 text-right space-y-1">
                    {generateConflicts.map((c, i) => (
                      <div key={i}>• {c.message}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
