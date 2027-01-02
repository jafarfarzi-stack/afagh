'use client';

import { faNum, type HigherTermOfferingItem, type HigherTermEligibility } from './enroll-model';

/** دروس ترم‌های بالاتر — بررسی شرایط کلی و ثبت خودکار درخواست اخذ. */
export default function HigherTermCourses({ offerings, eligibility, busy, windowOpen, onRequest }: {
  offerings: HigherTermOfferingItem[];
  eligibility: HigherTermEligibility;
  busy: boolean;
  windowOpen: boolean;
  onRequest: (offeringId: number) => void;
}) {
  return (
        <div className="card !p-4 bg-white border border-indigo-200 shadow-sm rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-2 gap-2">
            <div>
              <h2 className="font-extrabold text-sm sm:text-base text-indigo-950"><span aria-hidden="true">⬆️</span> دروس ترم‌های بالاتر — درخواست اخذ</h2>
              <p className="text-2xs text-slate-500 mt-0.5">
                این دروس در چارت شما برای ترم‌های بعد تعریف شده‌اند. در صورت فراهم‌بودن شرایط، با زدن دکمهٔ کنار درس، درخواست اخذ به‌صورت خودکار ثبت و برای بررسی مدیر گروه / کارشناس آموزش ارسال می‌شود.
              </p>
            </div>
            <span className="text-2xs font-bold text-slate-500">{faNum(offerings.length)} گروه</span>
          </div>

          <div className={`rounded-xl border p-3 text-xs space-y-2 ${eligibility.eligible ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
            <p className="font-extrabold flex items-center gap-1.5">
              <span aria-hidden="true">{eligibility.eligible ? '✅' : '⚠️'}</span>
              <span>
                {eligibility.eligible
                  ? 'شرایط کلی شما برای درخواست اخذ از ترم بالاتر فراهم است.'
                  : 'شرایط کلی شما برای درخواست اخذ از ترم بالاتر کامل نیست:'}
              </span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-2xs">
              <div className="bg-white/70 rounded-lg border border-slate-200 px-2.5 py-1.5">
                <p className="font-bold text-slate-600">معدل کل</p>
                <p className="font-black">
                  {eligibility.gpa != null ? faNum(eligibility.gpa) : '—'} / حداقل {faNum(eligibility.minGpa)}
                </p>
              </div>
              <div className="bg-white/70 rounded-lg border border-slate-200 px-2.5 py-1.5">
                <p className="font-bold text-slate-600">دروس ترم‌های قبل</p>
                <p className="font-black">
                  {eligibility.previousRemainingCount === 0
                    ? '✓ کامل گذرانده شده'
                    : `${faNum(eligibility.previousRemainingCount)} درس باقی‌مانده`}
                </p>
              </div>
              <div className="bg-white/70 rounded-lg border border-slate-200 px-2.5 py-1.5">
                <p className="font-bold text-slate-600">دروس ترم جاری</p>
                <p className="font-black">
                  {eligibility.ownTermMissingCount === 0
                    ? '✓ همه اخذ شده'
                    : `${faNum(eligibility.ownTermMissingCount)} درس اخذ نشده`}
                </p>
              </div>
              <div className="bg-white/70 rounded-lg border border-slate-200 px-2.5 py-1.5">
                <p className="font-bold text-slate-600">ظرفیت واحد تا سقف</p>
                <p className="font-black">
                  {faNum(eligibility.remainingUnits)} واحد باقی‌مانده از {faNum(eligibility.capUnits)} واحد
                </p>
              </div>
            </div>
            {eligibility.graduating && (
              <p className="text-2xs font-bold bg-white/70 border border-emerald-300 rounded-lg px-2.5 py-1.5 inline-block">
                
                <span aria-hidden="true">🎓</span> دانشجوی ترم آخر هستید ({faNum(eligibility.remainingUnitsToGraduate)} واحد تا فراغت) — از شرایط «معدل»، «گذراندن کامل ترم‌های قبل» و «اخذ کامل ترم جاری» معافید؛ فقط پیش‌نیاز، تداخل کلاسی/امتحانی، ظرفیت و سقف واحد برای هر درس بررسی می‌شود.
              </p>
            )}
            {eligibility.reasons.length > 0 && (
              <ul className="list-disc list-inside space-y-1 text-2xs font-medium">
                {eligibility.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2.5">
            {offerings.map(o => {
              const localReasons = o.checkReasons.filter(r => !eligibility.reasons.includes(r));
              const blocked = busy || !windowOpen || !eligibility.eligible || o.prereqMet === false
                || !!o.classConflict || !!o.examConflict || o.capacityFull || o.alreadyRequested;
              return (
                <div
                  key={o.id}
                  className={`flex flex-wrap items-center justify-between rounded-xl p-3.5 text-sm border transition-all ${
                    o.alreadyRequested
                      ? 'bg-emerald-50/70 border-emerald-300'
                      : 'bg-indigo-50/40 border-indigo-200'
                  }`}
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-extrabold text-slate-900 text-sm">{o.title}</p>
                      <span className="text-xs text-slate-500 font-mono" dir="ltr">({o.code})</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold">
                        گروه {faNum(o.group)}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-300 text-xs font-medium">
                        استاد: {o.professor}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold">
                        {faNum(o.units)} واحد
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold">
                        
                        <span aria-hidden="true">⬆️</span> ترم پیشنهادی: {faNum(o.recommendedSemester)}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>
                        
                        <span aria-hidden="true">🕒</span> <b>جلسات هفتگی:</b>{' '}
                        {o.classSchedules.length > 0
                          ? o.classSchedules.map(cs => `${cs.dayName} ساعت ${faNum(cs.startTime)} الی ${faNum(cs.endTime)}`).join(' و ')
                          : 'اعلام نشده'}
                      </span>
                      {o.examSchedule && (
                        <span>
                          
                          <span aria-hidden="true">📝</span> <b>امتحان پایان‌ترم:</b> تاریخ {faNum(o.examSchedule.examDate)} ساعت {faNum(o.examSchedule.startTime)}
                        </span>
                      )}
                    </div>

                    <div className="text-xs">
                      {o.capacityFull ? (
                        <span className="text-rose-600 font-bold"><span aria-hidden="true">⛔</span> ظرفیت تکمیل ({faNum(o.enrolled)}/{faNum(o.capacity)})</span>
                      ) : (
                        <span className="text-emerald-700 font-bold"><span aria-hidden="true">✅</span> ظرفیت باقی‌مانده: {faNum(o.capacity - o.enrolled)} از {faNum(o.capacity)} صندلی</span>
                      )}
                    </div>

                    {o.prereq && <p className="text-xs text-amber-700 font-medium">پیش‌نیاز: {o.prereq}</p>}

                    {localReasons.length > 0 && !o.alreadyRequested && (
                      <div className="space-y-1 text-2xs text-rose-800 bg-rose-50 p-2 rounded-lg border border-rose-200 font-medium">
                        {localReasons.map((r, i) => (
                          <p key={i}><span aria-hidden="true">⚠️</span> {r}</p>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-2 sm:mt-0">
                    {o.alreadyRequested ? (
                      <span className="text-2xs font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5">
                        
                        <span aria-hidden="true">⏳</span> درخواست ثبت شده — در انتظار تصمیم
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="bg-indigo-700 hover:bg-indigo-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                        disabled={blocked}
                        aria-label={`درخواست اخذ «${o.title}» از ترم بالاتر`}
                        onClick={() => onRequest(o.id)}
                        title={
                          blocked
                            ? (localReasons[0] || eligibility.reasons[0] || 'در حال حاضر امکان ثبت درخواست برای این درس نیست')
                            : 'ثبت خودکار درخواست اخذ از ترم بالاتر؛ صندلی رزرو و برای مدیر گروه/کارشناس آموزش ارسال می‌شود'
                        }
                      >
                        <span aria-hidden="true">⬆️</span>
                        <span>درخواست اخذ از ترم بالاتر</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-3xs text-slate-400 font-bold">
            در این درخواست، قواعد انتخاب واحد (پیش‌نیاز، تداخل کلاسی، تداخل امتحانی، ظرفیت و سقف واحد) به‌صورت خودکار بررسی می‌شود؛ تأیید نهایی با مدیر گروه / کارشناس آموزش است و پس از تأیید، درس به‌صورت خودکار در انتخاب واحد شما ثبت می‌شود.
          </p>
        </div>
  );
}
