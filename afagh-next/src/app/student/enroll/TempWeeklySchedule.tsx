'use client';

// برنامهٔ هفتگی موقت سبد — استخراج‌شده از EnrollClient (اقدام ۴ موج ۲ — فاز ۳)
import { useMemo } from 'react';
import { checkTimeOverlap, faNum, type CartItem } from './enroll-model';

// ────────────────────────────────────────────────────────────────────────────
// برنامه هفتگی موقت سبد — چیدمان زندهٔ جلسات دروس داخل سبد تا دانشجو پیش از
// ثبت نهایی ببیند تایم‌ها چگونه پر می‌شوند؛ تداخل‌ها قرمز مشخص می‌شوند.
// ────────────────────────────────────────────────────────────────────────────
export default function TempWeeklySchedule({ cart }: { cart: CartItem[] }) {
  const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

  const byDay = useMemo(() => {
    const all: { day: number; start: string; end: string; title: string; room?: string; conflict: boolean }[] = [];
    for (const c of cart)
      for (const cs of c.classSchedules)
        all.push({ day: cs.dayOfWeek, start: cs.startTime, end: cs.endTime, title: c.title, room: cs.room, conflict: false });
    for (const a of all)
      for (const b of all)
        if (a !== b && a.day === b.day && checkTimeOverlap(a.start, a.end, b.start, b.end)) a.conflict = true;
    const map: Record<number, typeof all> = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
    for (const e of all) if (map[e.day]) map[e.day].push(e);
    for (const k of Object.keys(map)) map[Number(k)].sort((x, y) => x.start.localeCompare(y.start));
    return map;
  }, [cart]);

  if (cart.length === 0) return null;
  const anyConflict = Object.values(byDay).some(list => list.some(e => e.conflict));

  return (
    <div className="card !p-4 bg-white border border-slate-200 shadow-sm rounded-2xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <h2 className="font-extrabold text-sm sm:text-base text-slate-900"><span aria-hidden="true">🗓️</span> برنامه هفتگی موقت سبد شما</h2>
        <span className={`text-2xs font-bold px-2.5 py-1 rounded-lg ${anyConflict ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
          {anyConflict ? <><span aria-hidden="true">{"⚠️"}</span>{" دارای تداخل زمانی"}</> : '✓ بدون تداخل زمانی'}
        </span>
      </div>
      <p className="text-2xs text-slate-500">
        این چیدمان بر اساس دروس فعلی سبد است و با هر افزودن/حذف به‌روز می‌شود تا پیش از ثبت نهایی ببینید تایم‌ها چگونه پر می‌شوند.
      </p>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
        {days.map((dn, di) => (
          <div key={dn} className="rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1.5 min-h-[110px]">
            <p className="text-2xs font-black text-slate-700 text-center border-b border-slate-200 pb-1">{dn}</p>
            {byDay[di].length === 0 && <p className="text-3xs text-slate-400 text-center pt-3">—</p>}
            {byDay[di].map((e, i) => (
              <div
                key={i}
                className={`rounded-lg p-1.5 text-3xs font-bold border ${
                  e.conflict ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-indigo-50 border-indigo-200 text-indigo-950'
                }`}
              >
                <p className="font-mono" dir="ltr">
                  {faNum(e.start)}–{faNum(e.end)}
                </p>
                <p className="leading-4 mt-0.5">{e.title}</p>
                {e.room && <p className="text-[12px] text-slate-500 mt-0.5"><span aria-hidden="true">🏛️</span> {e.room}</p>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
