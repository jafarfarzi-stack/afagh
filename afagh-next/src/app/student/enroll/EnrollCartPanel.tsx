'use client';

import { faNum } from './enroll-model';
import type { CartItem, Live, OfferingItem } from './enroll-model';

type CartConflict = { classConflicts: string[]; examConflicts: string[]; alternateGroup?: OfferingItem };

/** سبد موقت انتخاب واحد: وضعیت واحدها، تداخلها و دکمهٔ ثبت نهایی. */
export default function EnrollCartPanel({
  cart, cartConflicts, offerings, live, enrolledCount,
  totalUnits, effectiveMaxUnits, minAllowedUnits, unitStateLabel,
  overMaxUnits, underMinUnits, busy, windowOpen, queuePos, processing,
  onClearAll, onRemove, onSwitchGroup, onSubmit,
}: {
  cart: CartItem[];
  cartConflicts: Record<number, CartConflict>;
  offerings: OfferingItem[];
  live: Live;
  enrolledCount: number;
  totalUnits: number;
  effectiveMaxUnits: number;
  minAllowedUnits: number;
  unitStateLabel: string;
  overMaxUnits: boolean;
  underMinUnits: boolean;
  busy: boolean;
  windowOpen: boolean;
  queuePos: number | null;
  processing: boolean;
  onClearAll: () => void;
  onRemove: (id: number) => void;
  onSwitchGroup: (newOfferingId: number) => void;
  onSubmit: () => void;
}) {
  return (
      <div className="card !p-4 bg-white border border-slate-200 shadow-sm rounded-2xl space-y-3">
        <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
          <div className="flex items-center gap-3">
            <h2 className="font-extrabold text-base text-slate-900"><span aria-hidden="true">🛒</span> سبد انتخاب واحد</h2>
            <span
              className={`text-xs px-3 py-1 rounded-full font-bold inline-flex flex-wrap items-center gap-1.5 ${
                overMaxUnits
                  ? 'bg-rose-100 text-rose-800'
                  : underMinUnits
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              <span>{faNum(totalUnits)} واحد</span>
              <span>({faNum(cart.length)} درس)</span>
              <span>— سقف مجاز: {faNum(effectiveMaxUnits)} واحد</span>
              {minAllowedUnits > 0 && <span>· حداقل: {faNum(minAllowedUnits)} واحد</span>}
              <span className="font-black">· {unitStateLabel}</span>
            </span>
          </div>

          {cart.length > 0 && (
            <button
              onClick={onClearAll}
              disabled={busy}
              className="text-xs bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 rounded-xl font-bold transition-colors flex items-center gap-1"
            >
              <span><span aria-hidden="true">🗑️</span></span>
              <span>حذف همه (خالی کردن سبد)</span>
            </button>
          )}
        </div>

        {cart.length === 0 ? (
          <div className="text-center py-6 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-1">
            <p className="text-sm font-bold text-slate-600">سبد انتخاب واحد شما خالی است.</p>
            <p className="text-xs text-slate-400">
              {enrolledCount > 0
                ? 'دروس ثبت‌شدهٔ این نیمسال در پایین نمایش داده شده‌اند. برای افزودن درس جدید، از فهرست ارائه‌ها استفاده کنید.'
                : 'می‌توانید با دکمهٔ «چیدمان خودکار» دروس ترم را بدون تداخل بچینید یا از فهرست زیر گروه مورد نظر را اضافه کنید.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {cart.map((c, idx) => {
              const conf = cartConflicts[c.id];
              const isConflicted = conf && (conf.classConflicts.length > 0 || conf.examConflicts.length > 0);
              // ارائهٔ متناظر در کاتالوگ — برای استاد (تا پیش از اولین عملیات سبد) و وضعیت ظرفیت
              const cartOffering = offerings.find(o => o.id === c.id);
              const professor = c.professor ?? cartOffering?.professor;

              return (
                <div
                  key={c.id || idx}
                  className={`rounded-xl border p-3 text-sm transition-all space-y-2 ${
                    isConflicted
                      ? 'bg-amber-50/80 border-amber-300 shadow-sm'
                      : 'bg-emerald-50/70 border-emerald-200/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-emerald-200 text-emerald-900 flex items-center justify-center font-bold text-xs">
                        {faNum(idx + 1)}
                      </span>
                      <span className="font-extrabold text-slate-900 text-sm">{c.title}</span>
                      <span className="text-xs text-slate-500 font-mono" dir="ltr">
                        ({c.code})
                      </span>

                      {/* نشان گروه به‌صورت تفکیک‌شده و با عدد فارسی */}
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold mr-1">
                        گروه {faNum(c.group)}
                      </span>

                      {/* نشان تعداد واحد به‌صورت تفکیک‌شده و با عدد فارسی */}
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-white text-emerald-800 border border-emerald-300 text-xs font-bold mr-1">
                        {faNum(c.units)} واحد
                      </span>

                      {/* استاد درس — از عکس فوریِ سبد یا کاتالوگ */}
                      {professor && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-300 text-xs font-medium mr-1">
                          استاد: {professor}
                        </span>
                      )}
                      {(() => {
                        const lv = live[c.id];
                        const isFull = cartOffering ? (lv ? lv.remaining <= 0 : cartOffering.enrolled >= cartOffering.capacity) : false;
                        return isFull ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold mr-1">
                            
                            <span aria-hidden="true">⏳</span> اتاق انتظار — ظرفیت تکمیل
                          </span>
                        ) : null;
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {conf?.alternateGroup && (
                        <button
                          onClick={() => onSwitchGroup(conf.alternateGroup!.id)}
                          disabled={busy || !windowOpen}
                          aria-label={`تغییر «${c.title}» به گروه ${faNum(conf.alternateGroup.group)} بدون تداخل`}
                          className="text-xs bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-xl font-bold shadow-sm transition-all flex items-center gap-1 disabled:opacity-50"
                        >
                          <span aria-hidden="true">🔄</span>
                          <span>انتقال به گروه {faNum(conf.alternateGroup.group)} (بدون تداخل)</span>
                        </button>
                      )}

                      <button
                        className="text-xs bg-white hover:bg-rose-600 hover:text-white text-rose-600 border border-rose-300 px-3 py-1.5 rounded-xl font-bold transition-all shadow-sm active:scale-95 flex items-center gap-1"
                        disabled={busy}
                        aria-label={`حذف «${c.title}» از سبد`}
                        onClick={() => onRemove(c.id)}
                      >
                        <span aria-hidden="true">✕</span>
                        <span>حذف از سبد</span>
                      </button>
                    </div>
                  </div>

                  {/* جزئیات زمان‌بندی کلاس و امتحان در کارت سبد با برچسب‌های تفکیک‌شده و اعداد فارسی */}
                  <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1 bg-white/80 p-2.5 rounded-lg border border-slate-200">
                    <div className="flex items-center gap-1">
                      <span><span aria-hidden="true">📅</span></span>
                      <span className="font-bold">جلسات هفتگی:</span>
                      <span className="text-slate-600 font-medium">
                        {c.classSchedules.length > 0
                          ? c.classSchedules.map(cs => `${cs.dayName} ساعت ${faNum(cs.startTime)} الی ${faNum(cs.endTime)}`).join(' و ')
                          : 'اعلام خواهد شد'}
                      </span>
                    </div>
                    {c.classSchedules.some(cs => cs.room) && (
                      <div className="flex items-center gap-1 border-r border-slate-200 pr-3 mr-1 font-bold text-indigo-950">
                        <span><span aria-hidden="true">🏛️</span></span>
                        <span>محل کلاس:</span>
                        <span className="bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                          {c.classSchedules.map(cs => cs.room).filter(Boolean).join('، ')}
                        </span>
                      </div>
                    )}
                    {c.examSchedule && (
                      <div className="flex items-center gap-1 border-r border-slate-200 pr-3 mr-1">
                        <span><span aria-hidden="true">📝</span></span>
                        <span className="font-bold">امتحان پایان‌ترم:</span>
                        <span className="text-slate-600 font-medium">
                          تاریخ {faNum(c.examSchedule.examDate)} ساعت {faNum(c.examSchedule.startTime)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* هشدار‌های تداخل */}
                  {isConflicted && (
                    <div className="space-y-1 text-xs text-rose-800 bg-rose-50 p-2.5 rounded-lg border border-rose-200 font-medium">
                      {conf.classConflicts.map((cc, i) => (
                        <p key={i}><span aria-hidden="true">⚠️</span> {cc}</p>
                      ))}
                      {conf.examConflicts.map((ec, i) => (
                        <p key={i}><span aria-hidden="true">⚠️</span> {ec}</p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {overMaxUnits && (
          <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-bold flex items-center gap-2">
            <span><span aria-hidden="true">⛔</span></span>
            <span>تعداد واحد‌های سبد ({faNum(totalUnits)} واحد) بیش از سقف مجاز ترمیک ({faNum(effectiveMaxUnits)} واحد) است. لطفاً حداقل {faNum(totalUnits - effectiveMaxUnits)} واحد را حذف کنید.</span>
          </div>
        )}

        {underMinUnits && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 font-bold flex items-center gap-2">
            <span><span aria-hidden="true">⚠️</span></span>
            <span>تعداد واحد‌های سبد ({faNum(totalUnits)} واحد) کمتر از حداقل مجاز این ترم ({faNum(minAllowedUnits)} واحد) است؛ حداقل {faNum(minAllowedUnits - totalUnits)} واحد دیگر اضافه کنید.</span>
          </div>
        )}

        {cart.length > 0 && (
          <button
            className="btn-primary mt-3 w-full py-3 text-sm font-extrabold shadow-lg rounded-xl"
            disabled={busy || overMaxUnits || !windowOpen || queuePos !== null || processing}
            onClick={onSubmit}
          >
            {busy ? 'در حال ارسال و رزرو…' : `ثبت نهایی و اخذ قطعی (${faNum(totalUnits)} واحد)`}
          </button>
        )}
      </div>
  );
}
